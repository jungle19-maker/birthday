import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Sparkles, Stars } from '@react-three/drei';
import { motion } from 'framer-motion';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import {
  ArrowLeft,
  Flame,
  RotateCcw,
  Scissors,
  Sparkles as SparkleIcon,
  Wind,
} from 'lucide-react';
import * as THREE from 'three';
import { AnimatedBlessingQuote } from '../components/AnimatedBlessingQuote';
import { AnimatedEnglishLyrics } from '../components/AnimatedEnglishLyrics';
import { LoadingScreen } from '../components/LoadingScreen';
import { MusicControlBar } from '../components/MusicControlBar';
import { WebGLErrorBoundary } from '../components/shared/WebGLErrorBoundary';
import { getLyricAtTime } from '../data/birthdaySongLyrics';
import {
  CHARACTER_ASSET_SPEC,
  ENVIRONMENT_ASSETS,
  PROP_ASSETS,
} from '../scene/assets/assetManifest';
import { initKtx2Support, preloadOptimizedGLTF } from '../scene/assets/configureLoaders';
import { type CharacterAnimationState } from '../scene/character/animationStates';
import { BoyCharacter } from '../scene/character/BoyCharacter';
import { type CharacterRigReport } from '../scene/character/BoyCharacterController';
import { VolumetricLightBeam } from '../scene/effects/VolumetricLightBeam';
import { Scene1Adventure } from '../scene/story/Scene1Adventure';
import { StoryLightingRig } from '../scene/story/StoryLightingRig';
import {
  evaluateStoryFrame,
  STORY_SCENES,
  type StorySceneId,
} from '../scene/story/storyTimeline';
import {
  launchChorusMicroBurst,
  launchFireworksSalvo,
  launchSurpriseExplosion,
} from '../utils/confettiFX';
import { soundEngine, type SoundState } from '../utils/soundEngine';

const LazyScene2PlayfulRun = lazy(() => import('../scene/story/Scene2PlayfulRun'));
const LazyScene2Memories = lazy(() => import('../scene/story/Scene2Memories'));
const LazyScene3BirthdayCake = lazy(() => import('../scene/story/Scene3BirthdayCake'));
const LazyScene4DanceParty = lazy(() => import('../scene/story/Scene4DanceParty'));
const LazyScene6StarlightBridge = lazy(() => import('../scene/story/Scene6StarlightBridge'));
const LazyScene5FinalSurprise = lazy(() => import('../scene/story/Scene5FinalSurprise'));
const LazyCinematicPostProcessing = lazy(() =>
  import('../scene/effects/CinematicPostProcessing').then((m) => ({
    default: m.CinematicPostProcessing,
  }))
);

gsap.registerPlugin(ScrollTrigger);

// Preload ONLY Chapter 1 GLBs eagerly so /celebration mounts cleanly without saturating network
preloadOptimizedGLTF(CHARACTER_ASSET_SPEC.path);
preloadOptimizedGLTF(ENVIRONMENT_ASSETS.magicalArchStage.path);
preloadOptimizedGLTF(PROP_ASSETS.decorativeProps.path);

const FILM_DURATION_SECONDS = 58;

export interface CelebrationStoryPageProps {
  reducedMotion: boolean;
  isPageVisible: boolean;
  isLowPower: boolean;
  onBackToIntro: () => void;
}

interface StoryWorld3DProps {
  progressRef: React.MutableRefObject<number>;
  snapNextFrameRef: React.MutableRefObject<boolean>;
  pointerLookRef: React.MutableRefObject<{ x: number; y: number }>;
  activeScene: StorySceneId;
  unlockedMaxScene: number;
  reducedMotion: boolean;
  isLowPower: boolean;
  cakeReveal: number;
  candlesLit: boolean[];
  cakeCut: boolean;
  overrideAnim: CharacterAnimationState | null;
  onBlowCandle: (idx: number) => void;
  onCutCake: () => void;
  onMissingCharacter: (path: string) => void;
  onRigReport: (report: CharacterRigReport) => void;
}

const StoryWorld3D: React.FC<StoryWorld3DProps> = ({
  progressRef,
  snapNextFrameRef,
  pointerLookRef,
  activeScene,
  unlockedMaxScene,
  reducedMotion,
  isLowPower,
  cakeReveal,
  candlesLit,
  cakeCut,
  overrideAnim,
  onBlowCandle,
  onCutCake,
  onMissingCharacter,
  onRigReport,
}) => {
  const { camera, size } = useThree();
  const characterHolderRef = useRef<THREE.Group>(null);
  const lastAnimRef = useRef<CharacterAnimationState>('idle_breathing');
  const prevProgressRef = useRef<number>(progressRef.current);
  const [timelineAnim, setTimelineAnim] = useState<CharacterAnimationState>('idle_breathing');
  const lookVecRef = useRef({ x: 0, y: 0 });
  const lookAtVec = useMemo(() => new THREE.Vector3(0, 1.04, -33.2), []);
  const orbitPosVec = useMemo(() => new THREE.Vector3(), []);
  const cakeZoomCamVec = useMemo(() => new THREE.Vector3(), []);
  const cakeZoomLookVec = useMemo(() => new THREE.Vector3(), []);

  const isPortrait = size.width / Math.max(1, size.height) < 0.95;

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const evaluated = evaluateStoryFrame(progressRef.current, isPortrait);
    const forceSnap = snapNextFrameRef.current;
    snapNextFrameRef.current = false;
    const jumped = forceSnap || Math.abs(evaluated.progress - prevProgressRef.current) > 0.07;
    prevProgressRef.current = evaluated.progress;

    const damp = jumped || reducedMotion ? 1 : 1 - Math.exp(-6.8 * delta);

    const targetCamPos = evaluated.camPos.clone();
    const targetLookAt = evaluated.camLookAt.clone();
    let targetFov = evaluated.fov;

    // Silky-smooth orbital sweep entry/exit blend in Chapter 5 (Dance Floor)
    const p = evaluated.progress;
    const orbitIn = THREE.MathUtils.smoothstep(p, 0.59, 0.625);
    const orbitOut = 1 - THREE.MathUtils.smoothstep(p, 0.705, 0.74);
    const orbitBlend = reducedMotion ? 0 : orbitIn * orbitOut;
    if (orbitBlend > 0.001) {
      const orbitAngle = ((p - 0.59) / 0.15) * Math.PI * 1.45;
      const radius = isPortrait ? 5.1 : 3.65;
      orbitPosVec.set(
        Math.sin(orbitAngle) * radius,
        (isPortrait ? 1.82 : 1.62) + Math.sin(state.clock.elapsedTime * 0.8) * 0.07,
        2.5 + Math.cos(orbitAngle) * radius
      );
      targetCamPos.lerp(orbitPosVec, orbitBlend);
    }

    // Smooth cinematic zoom when interacting with BLOW CANDLES or CUT THE CAKE (both Swap & Cake visible)
    const cakeInteracting =
      !reducedMotion &&
      (overrideAnim === 'blowing_candles' || overrideAnim === 'cake_cutting');
    if (cakeInteracting) {
      cakeZoomCamVec.set(
        (overrideAnim === 'blowing_candles' ? -0.08 : 0.14) + (isPortrait ? 0.24 : 0),
        isPortrait ? 1.86 : 1.66,
        isPortrait ? 2.65 : 1.52
      );
      cakeZoomLookVec.set(0.08, 1.18, -1.68);
      targetCamPos.copy(cakeZoomCamVec);
      targetLookAt.copy(cakeZoomLookVec);
      targetFov = isPortrait ? 48 : 40;
    } else if (!isLowPower && !reducedMotion && orbitBlend < 0.25) {
      targetCamPos.x += pointerLookRef.current.x * 0.12;
      targetCamPos.y += pointerLookRef.current.y * 0.06;
    }

    const camDamp = cakeInteracting && !forceSnap ? 1 - Math.exp(-3.8 * delta) : damp;
    if (camDamp >= 1) {
      camera.position.copy(targetCamPos);
      lookAtVec.copy(targetLookAt);
    } else {
      camera.position.lerp(targetCamPos, camDamp);
      lookAtVec.lerp(targetLookAt, camDamp);
    }
    camera.lookAt(lookAtVec);

    const pCam = camera as THREE.PerspectiveCamera;
    if (pCam.isPerspectiveCamera && Math.abs(pCam.fov - targetFov) > 0.05) {
      pCam.fov = camDamp >= 1 ? targetFov : THREE.MathUtils.lerp(pCam.fov, targetFov, camDamp);
      pCam.updateProjectionMatrix();
    }

    if (characterHolderRef.current) {
      if (damp >= 1) {
        characterHolderRef.current.position.copy(evaluated.charPos);
        characterHolderRef.current.rotation.y = evaluated.charRotY;
      } else {
        characterHolderRef.current.position.lerp(evaluated.charPos, Math.min(1, damp * 1.25));
        characterHolderRef.current.rotation.y = THREE.MathUtils.lerp(
          characterHolderRef.current.rotation.y,
          evaluated.charRotY,
          Math.min(1, damp * 1.25)
        );
      }
    }

    lookVecRef.current.x = pointerLookRef.current.x * 0.7;
    lookVecRef.current.y = pointerLookRef.current.y * 0.45;

    if (lastAnimRef.current !== evaluated.animation) {
      lastAnimRef.current = evaluated.animation;
      setTimelineAnim(evaluated.animation);
    }
  });

  const activeAnim = overrideAnim ?? timelineAnim;

  return (
    <>
      <StoryLightingRig
        progressRef={progressRef}
        shadows={!isLowPower}
        shadowMapSize={isLowPower ? 512 : 1024}
        isLowPower={isLowPower}
      />

      {/* Continuous glossy deep-violet walkway spanning all 7 journey chapters (-40 -> +22) */}
      <mesh position={[0, -0.02, -9]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[16, 62]} />
        <meshPhysicalMaterial
          color="#130a32"
          roughness={0.46}
          metalness={0.08}
          clearcoat={isLowPower ? 0 : 0.32}
          clearcoatRoughness={0.32}
        />
      </mesh>

      {!reducedMotion && (
        <Stars
          radius={44}
          depth={28}
          count={isLowPower ? 260 : 750}
          factor={2.4}
          saturation={0.5}
          fade
          speed={0.4}
        />
      )}

      <Suspense fallback={null}>
        <group ref={characterHolderRef} position={[0, 0, -33.6]}>
          <BoyCharacter
            modelUrl={CHARACTER_ASSET_SPEC.path}
            animationState={activeAnim}
            lookTarget={lookVecRef.current}
            castShadow={!isLowPower}
            onMissingAsset={onMissingCharacter}
            onRigReport={onRigReport}
          />
        </group>

        <group visible={activeScene <= 3}>
          <Scene1Adventure reducedMotion={reducedMotion} isLowPower={isLowPower} />
        </group>
      </Suspense>

      {unlockedMaxScene >= 2 && (
        <Suspense fallback={null}>
          <group visible={activeScene <= 4}>
            <LazyScene2PlayfulRun reducedMotion={reducedMotion} isLowPower={isLowPower} />
          </group>
        </Suspense>
      )}
      {unlockedMaxScene >= 3 && (
        <Suspense fallback={null}>
          <group visible={activeScene >= 1 && activeScene <= 5}>
            <LazyScene2Memories reducedMotion={reducedMotion} isLowPower={isLowPower} isPortrait={isPortrait} />
          </group>
        </Suspense>
      )}
      {unlockedMaxScene >= 4 && (
        <Suspense fallback={null}>
          <group visible={activeScene >= 2 && activeScene <= 6}>
            <LazyScene3BirthdayCake
              cakeReveal={cakeReveal}
              litStates={candlesLit}
              cakeCut={cakeCut}
              onBlowCandle={onBlowCandle}
              onCutCake={onCutCake}
              reducedMotion={reducedMotion}
              isLowPower={isLowPower}
            />
          </group>
        </Suspense>
      )}
      {unlockedMaxScene >= 5 && (
        <Suspense fallback={null}>
          <group visible={activeScene >= 3 && activeScene <= 6}>
            <LazyScene4DanceParty
              confettiActive={activeScene === 5}
              reducedMotion={reducedMotion}
              isLowPower={isLowPower}
            />
            <VolumetricLightBeam
              position={[0, 2.3, 2.5]}
              topRadius={0.32}
              bottomRadius={1.7}
              height={4.4}
              color="#f472b6"
              opacity={0.065}
              reducedMotion={reducedMotion}
              isLowPower={isLowPower}
            />
          </group>
        </Suspense>
      )}
      {unlockedMaxScene >= 6 && (
        <Suspense fallback={null}>
          <group visible={activeScene >= 4}>
            <LazyScene6StarlightBridge reducedMotion={reducedMotion} isLowPower={isLowPower} />
          </group>
        </Suspense>
      )}
      {unlockedMaxScene >= 7 && (
        <Suspense fallback={null}>
          <group visible={activeScene >= 5}>
            <LazyScene5FinalSurprise
              confettiActive={activeScene === 7}
              reducedMotion={reducedMotion}
              isLowPower={isLowPower}
            />
          </group>
        </Suspense>
      )}

      {!reducedMotion && (
        <Sparkles
          count={isLowPower ? 26 : 70}
          scale={[11, 5, 52]}
          position={[0, 2.2, -9]}
          size={2.2}
          speed={0.3}
          color="#fde047"
        />
      )}

      {!reducedMotion && !isLowPower && (
        <Suspense fallback={null}>
          <LazyCinematicPostProcessing enabled isLowPower={isLowPower} bloomIntensity={0.34} />
        </Suspense>
      )}
    </>
  );
};

export const CelebrationStoryPage: React.FC<CelebrationStoryPageProps> = ({
  reducedMotion,
  isPageVisible,
  isLowPower,
  onBackToIntro,
}) => {
  const scrollRootRef = useRef<HTMLDivElement>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const progressRef = useRef(0);
  const snapNextFrameRef = useRef(false);
  const pointerLookRef = useRef({ x: 0, y: 0 });
  const manualOverrideRef = useRef<{ blown: boolean; cut: boolean }>({ blown: false, cut: false });
  const prevLitCountRef = useRef(0);
  const actionTimersRef = useRef<number[]>([]);
  const finaleBurstTriggeredRef = useRef(false);
  const lastChorusCueRef = useRef<string | null>(null);
  const isMutedRef = useRef(false);

  const scheduleActionTimeout = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    actionTimersRef.current.push(id);
  }, []);

  useEffect(() => {
    return () => {
      actionTimersRef.current.forEach((id) => window.clearTimeout(id));
      actionTimersRef.current = [];
    };
  }, []);

  const [activeScene, setActiveScene] = useState<StorySceneId>(1);
  const [unlockedMaxScene, setUnlockedMaxScene] = useState<number>(2);
  const [scrollPct, setScrollPct] = useState(0);
  const [cakeReveal, setCakeReveal] = useState(0);
  const [candlesLit, setCandlesLit] = useState<boolean[]>([false, false, false, false, false]);
  const [cakeCut, setCakeCut] = useState(false);
  const [overrideAnim, setOverrideAnim] = useState<CharacterAnimationState | null>(null);
  const [isPlayingFilm, setIsPlayingFilm] = useState(!reducedMotion);
  const [soundState, setSoundState] = useState<SoundState>(() => soundEngine.getState());
  const [missingCharPath, setMissingCharPath] = useState<string | null>(null);
  const [rigReady, setRigReady] = useState(false);

  useEffect(() => {
    isMutedRef.current = soundState.isMuted;
  }, [soundState.isMuted]);

  // Progressive scene streaming: once Chapter 1 mounts cleanly, unlock remaining chapters sequentially
  useEffect(() => {
    if (!rigReady || unlockedMaxScene >= 7) return;
    const timer = window.setTimeout(() => {
      setUnlockedMaxScene((prev) => Math.min(7, prev + 1));
    }, 320);
    return () => window.clearTimeout(timer);
  }, [rigReady, unlockedMaxScene]);

  useEffect(() => {
    setUnlockedMaxScene((prev) => Math.max(prev, Math.min(7, activeScene + 1)));
  }, [activeScene]);

  // Pause GSAP ticker cleanly when tab is hidden to stop background GPU/CPU work
  useEffect(() => {
    if (!isPageVisible) {
      gsap.ticker.sleep();
    } else {
      gsap.ticker.wake();
    }
  }, [isPageVisible]);

  useEffect(() => {
    return soundEngine.subscribe((next) => {
      setSoundState(next);
      if (next.isPlaying && !next.isMuted && next.volume > 0 && isPageVisible && !reducedMotion) {
        const cue = getLyricAtTime(next.songTime);
        if (cue.id !== lastChorusCueRef.current) {
          lastChorusCueRef.current = cue.id;
          if (cue.isChorusPeak) {
            launchChorusMicroBurst();
          }
        }
      }
    });
  }, [isPageVisible, reducedMotion]);

  // Ensure background song starts smoothly on entry / mobile first gesture unless user turned it off
  useEffect(() => {
    soundEngine.startMusic();
  }, []);

  // Lenis smooth cinematic scrolling + GSAP ScrollTrigger sync
  useEffect(() => {
    const rootEl = scrollRootRef.current;
    if (!rootEl) return;

    const lenis = new Lenis({
      duration: reducedMotion ? 0.1 : 1.1,
      easing: (t) => 1 - Math.pow(1 - t, 3),
      smoothWheel: !reducedMotion,
    });
    lenisRef.current = lenis;

    const onLenisScroll = () => {
      ScrollTrigger.update();
    };
    lenis.on('scroll', onLenisScroll);

    const tick = (timeSec: number) => {
      lenis.raf(timeSec * 1000);
    };
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: rootEl,
        start: 'top top',
        end: 'bottom bottom',
        scrub: true,
        onUpdate: (self) => {
          const p = self.progress;
          progressRef.current = p;

          const isPortrait = window.innerWidth / Math.max(1, window.innerHeight) < 0.95;
          const frame = evaluateStoryFrame(p, isPortrait);
          setActiveScene((prev) => (prev === frame.scene ? prev : frame.scene));
          setScrollPct(Math.round(p * 100));
          setCakeReveal(frame.cakeReveal);

          if (!manualOverrideRef.current.blown) {
            if (frame.autoBlowProgress) {
              setCandlesLit((prev) => (prev.some(Boolean) ? [false, false, false, false, false] : prev));
              if (prevLitCountRef.current > 0) {
                prevLitCountRef.current = 0;
              }
            } else if (frame.litTargetCount !== prevLitCountRef.current) {
              if (frame.litTargetCount > prevLitCountRef.current && !isMutedRef.current) {
                soundEngine.playSparkle(frame.litTargetCount);
              }
              prevLitCountRef.current = frame.litTargetCount;
              setCandlesLit(Array.from({ length: 5 }, (_, i) => i < frame.litTargetCount));
            }
          }

          if (!manualOverrideRef.current.cut && p >= 0.56) {
            setCakeCut(true);
          } else if (!manualOverrideRef.current.cut && p < 0.535) {
            setCakeCut(false);
          }

          if (p >= 0.92 && !finaleBurstTriggeredRef.current) {
            finaleBurstTriggeredRef.current = true;
            launchSurpriseExplosion();
          } else if (p < 0.86) {
            finaleBurstTriggeredRef.current = false;
          }
        },
      });
    }, scrollRootRef);

    return () => {
      ctx.revert();
      gsap.ticker.remove(tick);
      lenis.off('scroll', onLenisScroll);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, [reducedMotion]);

  // Auto-Play Cinema Director Reel: glides continuously like a 3D animated movie
  useEffect(() => {
    if (!isPlayingFilm || reducedMotion || !isPageVisible) {
      return;
    }

    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      const rootEl = scrollRootRef.current;
      if (rootEl) {
        const maxScroll = Math.max(1, rootEl.scrollHeight - window.innerHeight);
        const currentY = window.scrollY;
        if (currentY >= maxScroll - 2) {
          setIsPlayingFilm(false);
          launchFireworksSalvo();
          return;
        }
        const nextY = Math.min(maxScroll, currentY + (dt / FILM_DURATION_SECONDS) * maxScroll);
        if (lenisRef.current) {
          lenisRef.current.scrollTo(nextY, { immediate: true });
        } else {
          window.scrollTo(0, nextY);
        }
      }
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlayingFilm, reducedMotion, isPageVisible]);

  // Pause auto-play gracefully when user manually scrolls via wheel or touch
  useEffect(() => {
    if (!isPlayingFilm) return;
    const pauseOnManualInput = () => setIsPlayingFilm(false);
    window.addEventListener('wheel', pauseOnManualInput, { passive: true });
    window.addEventListener('touchstart', pauseOnManualInput, { passive: true });
    return () => {
      window.removeEventListener('wheel', pauseOnManualInput);
      window.removeEventListener('touchstart', pauseOnManualInput);
    };
  }, [isPlayingFilm]);

  const scrollToProgress = useCallback(
    (progress: number, immediate = false) => {
      const rootEl = scrollRootRef.current;
      if (!rootEl) return;
      const clamped = Math.min(1, Math.max(0, progress));
      if (immediate) {
        const isPortrait = window.innerWidth / Math.max(1, window.innerHeight) < 0.95;
        const frame = evaluateStoryFrame(clamped, isPortrait);
        snapNextFrameRef.current = true;
        progressRef.current = clamped;
        setActiveScene(frame.scene);
        setUnlockedMaxScene((prev) => Math.max(prev, Math.min(7, frame.scene + 1)));
        setScrollPct(Math.round(clamped * 100));
        setCakeReveal(frame.cakeReveal);
      }
      const maxScroll = Math.max(1, rootEl.scrollHeight - window.innerHeight);
      const targetY = Math.round(clamped * maxScroll);
      if (lenisRef.current) {
        lenisRef.current.scrollTo(targetY, {
          immediate: immediate || reducedMotion,
          duration: 0.75,
        });
      } else {
        window.scrollTo({ top: targetY, behavior: immediate || reducedMotion ? 'auto' : 'smooth' });
      }
      ScrollTrigger.update();
    },
    [reducedMotion]
  );

  const scrollToScene = (sceneId: StorySceneId) => {
    const meta = STORY_SCENES.find((s) => s.id === sceneId);
    if (!meta) return;
    setIsPlayingFilm(false);
    setUnlockedMaxScene((prev) => Math.max(prev, Math.min(7, sceneId + 1)));
    scrollToProgress(meta.previewProgress, true);
  };

  const handleBlowCandles = useCallback(() => {
    manualOverrideRef.current.blown = true;
    setCandlesLit([false, false, false, false, false]);
    setOverrideAnim('blowing_candles');
    if (!soundState.isMuted) soundEngine.playBlowOut();
    scheduleActionTimeout(() => setOverrideAnim(null), 2400);
  }, [soundState.isMuted, scheduleActionTimeout]);

  const handleBlowSingleCandle = useCallback(
    (idx: number) => {
      manualOverrideRef.current.blown = true;
      setCandlesLit((prev) => prev.map((lit, i) => (i === idx ? false : lit)));
      setOverrideAnim('blowing_candles');
      if (!soundState.isMuted) soundEngine.playBlowOut();
      scheduleActionTimeout(() => setOverrideAnim(null), 1600);
    },
    [soundState.isMuted, scheduleActionTimeout]
  );

  const handleCutCake = useCallback(() => {
    manualOverrideRef.current.cut = true;
    setCakeCut(true);
    setOverrideAnim('cake_cutting');
    if (!soundState.isMuted) soundEngine.playUnwrap();
    launchSurpriseExplosion();
    scheduleActionTimeout(() => {
      setOverrideAnim('celebrating');
      scheduleActionTimeout(() => setOverrideAnim(null), 2000);
    }, 2200);
  }, [soundState.isMuted, scheduleActionTimeout]);

  const handleResetCake = useCallback(() => {
    manualOverrideRef.current.blown = false;
    manualOverrideRef.current.cut = false;
    setCakeCut(false);
    setCandlesLit([true, true, true, true, true]);
    setOverrideAnim('looking_happy');
    scheduleActionTimeout(() => setOverrideAnim(null), 1200);
  }, [scheduleActionTimeout]);

  const handleMissingChar = useCallback((path: string) => {
    setMissingCharPath(path);
  }, []);

  const handleRigReport = useCallback((report: CharacterRigReport) => {
    if (report.hasSkeleton) {
      setMissingCharPath(null);
      setRigReady(true);
    }
  }, []);

  const activeMeta = STORY_SCENES.find((s) => s.id === activeScene) ?? STORY_SCENES[0];

  return (
    <div
      ref={scrollRootRef}
      tabIndex={-1}
      onPointerMove={(e) => {
        if (isLowPower || reducedMotion) return;
        pointerLookRef.current.x = (e.clientX / window.innerWidth) * 2 - 1;
        pointerLookRef.current.y = -((e.clientY / window.innerHeight) * 2 - 1);
      }}
      className="relative w-full h-[784vh] bg-[#13092e] text-white select-none"
    >
      {/* Persistent Sticky 3D Movie Canvas */}
      <div className="sticky top-0 h-[100dvh] w-full overflow-hidden">
        <WebGLErrorBoundary
          fallback={
            <div className="flex h-full flex-col items-center justify-center bg-[#120826] p-6 text-center">
              <h1 className="font-fredoka text-3xl">
                <span className="rainbow-text">HAPPY BIRTHDAY SWAP</span>{' '}
                <span aria-hidden="true">❤️</span>
                <span className="rainbow-text">!</span>
              </h1>
              <p className="mt-2 text-sm text-purple-200">
                WebGL could not initialize in this browser. Please enable hardware acceleration and reload.
              </p>
              <button
                type="button"
                onClick={onBackToIntro}
                className="mt-4 rounded-full bg-amber-400 px-5 py-2 text-sm font-bold text-slate-950"
              >
                Back to Intro
              </button>
            </div>
          }
        >
          <Canvas
            shadows={isLowPower ? true : 'soft'}
            dpr={isLowPower ? [1, 1.25] : [1, 1.75]}
            camera={{ position: [1.05, 1.82, -28.4], fov: 44, near: 0.1, far: 95 }}
            frameloop={!isPageVisible ? 'demand' : 'always'}
            onCreated={({ gl }) => initKtx2Support(gl)}
            gl={{
              antialias: !isLowPower,
              powerPreference: 'high-performance',
              toneMapping: THREE.ACESFilmicToneMapping,
              toneMappingExposure: 1.08,
            }}
          >
            <StoryWorld3D
              progressRef={progressRef}
              snapNextFrameRef={snapNextFrameRef}
              pointerLookRef={pointerLookRef}
              activeScene={activeScene}
              unlockedMaxScene={unlockedMaxScene}
              reducedMotion={reducedMotion}
              isLowPower={isLowPower}
              cakeReveal={cakeReveal}
              candlesLit={candlesLit}
              cakeCut={cakeCut}
              overrideAnim={overrideAnim}
              onBlowCandle={handleBlowSingleCandle}
              onCutCake={handleCutCake}
              onMissingCharacter={handleMissingChar}
              onRigReport={handleRigReport}
            />
          </Canvas>
        </WebGLErrorBoundary>

        <LoadingScreen ready={rigReady} label="LOADING 3D BIRTHDAY STORY" />

        {/* Subtle Top/Bottom Cinema Contrast Vignettes */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-32 sm:h-40 bg-gradient-to-b from-[#070618]/85 via-[#070618]/35 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-44 sm:h-48 bg-gradient-to-t from-[#070618]/90 via-[#070618]/40 to-transparent"
        />

        {/* Mobile-Responsive Floating Header Controls */}
        <div className="fixed left-2.5 right-2.5 sm:left-4 sm:right-4 top-[max(0.75rem,env(safe-area-inset-top))] z-30 flex items-start justify-between gap-2 pointer-events-none">
          {/* Chapter Progress & 7-Chapter Quick Jump */}
          <div className="pointer-events-auto min-w-0 flex-1 max-w-[250px] sm:max-w-sm rounded-2xl border border-white/15 bg-slate-950/75 px-3 py-2 backdrop-blur-md">
            <div className="flex items-center justify-between gap-2">
              <span className="font-baloo text-[10px] sm:text-xs font-extrabold tracking-wider sm:tracking-widest text-amber-300 truncate">
                {activeMeta.tag}
              </span>
              <span className="shrink-0 text-[10px] font-semibold text-slate-300">{scrollPct}%</span>
            </div>
            <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full rounded-full bg-gradient-to-r from-pink-500 via-amber-400 to-sky-400 transition-[width] duration-150"
                style={{ width: `${scrollPct}%` }}
              />
            </div>
            <div className="mt-0.5 flex items-center gap-0.5">
              {STORY_SCENES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => scrollToScene(s.id)}
                  aria-label={`Jump to ${s.tag}`}
                  className="py-1.5 px-0.5 flex items-center justify-center"
                >
                  <span
                    className={`block h-2 rounded-full transition-all ${
                      activeScene === s.id
                        ? 'w-5 bg-amber-300'
                        : 'w-2 bg-white/30 hover:bg-white/60'
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>

          {/* Right Compact Touch-Friendly Music ON/OFF, Volume & Intro Action Cluster */}
          <div className="pointer-events-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
            <MusicControlBar soundState={soundState} reducedMotion={reducedMotion} />
            <button
              type="button"
              onClick={onBackToIntro}
              aria-label="Back to Intro"
              className="flex h-9 sm:h-10 items-center gap-1 rounded-full border border-white/20 bg-slate-950/75 px-2.5 sm:px-3 text-xs text-slate-200 backdrop-blur-md transition hover:border-white/50 active:scale-95"
            >
              <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Intro</span>
            </button>
          </div>
        </div>

        {/* Chapter 7 Animated Celestial Birthday Blessing Quote */}
        {activeScene === 7 && (
          <div className="pointer-events-none fixed inset-x-0 top-[max(5.1rem,calc(env(safe-area-inset-top)+4.2rem))] z-20 px-3 sm:px-4">
            <AnimatedBlessingQuote reducedMotion={reducedMotion} />
          </div>
        )}

        {/* Bottom Synced English Song Lyrics & Essential Interactive Controls (no subtitles/descriptions) */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center px-3 sm:px-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-center">
          <AnimatedEnglishLyrics
            soundState={soundState}
            reducedMotion={reducedMotion}
            className="mb-2.5"
          />

          {activeScene === 7 && (
            <motion.h1
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="mb-1 font-fredoka text-2xl sm:text-5xl md:text-6xl font-bold tracking-tight drop-shadow-[0_6px_26px_rgba(0,0,0,0.75)]"
            >
              <span className="rainbow-text">HAPPY BIRTHDAY SWAP</span>{' '}
              <span aria-hidden="true">❤️</span>
              <span className="rainbow-text">!</span>
            </motion.h1>
          )}

          {/* Chapter 4 Interactive Birthday Cake Controls */}
          {activeScene === 4 && (
            <div className="pointer-events-auto mt-2.5 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={handleBlowCandles}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-gradient-to-r from-sky-400 to-cyan-300 px-3.5 sm:px-4 py-1.5 text-xs sm:text-sm font-baloo font-bold text-slate-950 shadow-[0_8px_24px_rgba(56,189,248,0.4)] transition duration-200 hover:scale-105 hover:brightness-110 active:scale-95"
              >
                <Wind className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                <span>BLOW CANDLES</span>
              </button>
              <button
                type="button"
                onClick={handleCutCake}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-gradient-to-r from-pink-500 via-rose-500 to-amber-400 px-4 sm:px-5 py-1.5 text-xs sm:text-sm font-baloo font-bold text-white shadow-[0_10px_30px_rgba(236,72,153,0.5)] transition duration-200 hover:scale-105 hover:brightness-110 active:scale-95"
              >
                <Scissors className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                <span>{cakeCut ? 'CAKE CUT! CELEBRATE' : 'CUT THE CAKE'}</span>
              </button>
              {(cakeCut || !candlesLit.some(Boolean)) && (
                <button
                  type="button"
                  onClick={() => {
                    handleResetCake();
                    scrollRootRef.current?.focus();
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-full border border-amber-300/35 bg-slate-950/75 px-3 py-1.5 text-xs font-medium text-amber-200 backdrop-blur-md transition duration-200 hover:scale-105 hover:border-amber-300 active:scale-95"
                >
                  <Flame className="h-3.5 w-3.5" />
                  <span>Relight</span>
                </button>
              )}
            </div>
          )}

          {/* Chapter 5 Dance Floor Quick Cheer */}
          {activeScene === 5 && (
            <div className="pointer-events-auto mt-2.5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  launchSurpriseExplosion();
                  launchFireworksSalvo();
                  if (!soundState.isMuted) soundEngine.startMusic();
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-gradient-to-r from-fuchsia-500 to-amber-400 px-4 py-1.5 text-xs sm:text-sm font-baloo font-bold text-slate-950 shadow-lg transition hover:scale-105 active:scale-95"
              >
                <SparkleIcon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                <span>FIREWORKS &amp; MUSIC</span>
              </button>
            </div>
          )}

          {/* Chapter 7 Grand Finale Actions */}
          {activeScene === 7 && (
            <div className="pointer-events-auto mt-3 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  handleResetCake();
                  scrollToProgress(0, true);
                  if (!reducedMotion) setIsPlayingFilm(true);
                }}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-gradient-to-r from-pink-500 via-amber-400 to-sky-400 px-5 py-2 text-xs sm:text-sm font-baloo font-bold text-slate-950 shadow-xl transition hover:scale-105 active:scale-95"
              >
                <RotateCcw className="h-4 w-4" />
                <span>REPLAY STORY</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  launchFireworksSalvo();
                  setOverrideAnim('celebrating');
                  scheduleActionTimeout(() => setOverrideAnim(null), 2200);
                }}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-amber-300/45 bg-slate-950/75 px-5 py-2 text-xs sm:text-sm font-baloo font-bold text-amber-200 backdrop-blur-md transition hover:bg-amber-400/20 active:scale-95"
              >
                <SparkleIcon className="h-4 w-4" />
                <span>CELEBRATE AGAIN</span>
              </button>
            </div>
          )}

          {missingCharPath && !rigReady && (
            <p className="mt-1.5 rounded-full border border-amber-300/25 bg-slate-950/75 px-3 py-0.5 text-[10px] text-amber-200/85">
              Awaiting external character GLB: <code>{missingCharPath}</code>
            </p>
          )}
        </div>
      </div>

      {/* Scroll-trigger pacing zones (7 chapters * 112vh = 784vh, zero scroll locking) */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        {STORY_SCENES.map((s) => (
          <div key={s.id} data-story-scene={s.id} className="h-[112vh] w-full" />
        ))}
      </div>
    </div>
  );
};

export default CelebrationStoryPage;
