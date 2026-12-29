import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Sparkles } from '@react-three/drei';
import { AnimatePresence, motion } from 'framer-motion';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import {
  ArrowLeft,
  Captions,
  ChevronLeft,
  ChevronRight,
  Film,
  Flame,
  Images,
  Pause,
  Play,
  RotateCcw,
  Scissors,
  Shirt,
  Sparkles as SparkleIcon,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';
import * as THREE from 'three';
import { WebGLErrorBoundary } from '../components/shared/WebGLErrorBoundary';
import { getLyricAtTime } from '../data/birthdaySongLyrics';
import { CURATED_PHOTOS, PERSONAL_VIDEO_REELS } from '../data/celebrationData';
import { CHARACTER_ASSET_SPEC } from '../scene/assets/assetManifest';
import { type CharacterAnimationState } from '../scene/character/animationStates';
import { BoyCharacter } from '../scene/character/BoyCharacter';
import { type CharacterRigReport } from '../scene/character/BoyCharacterController';
import { CinematicPostProcessing } from '../scene/effects/CinematicPostProcessing';
import { type FloatingPhotoFrameItem } from '../scene/props/FloatingPhotoFrames';
import { Scene1Adventure } from '../scene/story/Scene1Adventure';
import { Scene2Memories } from '../scene/story/Scene2Memories';
import { Scene3BirthdayCake } from '../scene/story/Scene3BirthdayCake';
import { Scene4DanceParty } from '../scene/story/Scene4DanceParty';
import { Scene5FinalSurprise } from '../scene/story/Scene5FinalSurprise';
import { StoryLightingRig } from '../scene/story/StoryLightingRig';
import {
  evaluateStoryFrame,
  STORY_SCENES,
  type StorySceneId,
} from '../scene/story/storyTimeline';
import { launchFireworksSalvo, launchSurpriseExplosion } from '../utils/confettiFX';
import { soundEngine, type SoundState } from '../utils/soundEngine';

gsap.registerPlugin(ScrollTrigger);

type CharacterVariantKey = 'boy' | 'lantern' | 'festive';

const CHARACTER_STYLE_OPTIONS: Array<{ key: CharacterVariantKey; label: string; path: string }> = [
  { key: 'boy', label: 'Hero Hoodie', path: CHARACTER_ASSET_SPEC.variants.boy },
  { key: 'lantern', label: 'Lantern Coat', path: CHARACTER_ASSET_SPEC.variants.lantern },
  { key: 'festive', label: 'Festive Vest', path: CHARACTER_ASSET_SPEC.variants.festive },
];

const FILM_DURATION_SECONDS = 46;

export interface CelebrationStoryPageProps {
  reducedMotion: boolean;
  isPageVisible: boolean;
  isLowPower: boolean;
  onBackToIntro: () => void;
}

interface StoryWorld3DProps {
  progressRef: React.MutableRefObject<number>;
  pointerLookRef: React.MutableRefObject<{ x: number; y: number }>;
  activeScene: StorySceneId;
  characterUrl: string;
  reducedMotion: boolean;
  isLowPower: boolean;
  cakeReveal: number;
  candlesLit: boolean[];
  cakeCut: boolean;
  overrideAnim: CharacterAnimationState | null;
  onBlowCandle: (idx: number) => void;
  onCutCake: () => void;
  onSelectPhoto: (item: FloatingPhotoFrameItem) => void;
  onMissingCharacter: (path: string) => void;
  onRigReport: (report: CharacterRigReport) => void;
}

const StoryWorld3D: React.FC<StoryWorld3DProps> = ({
  progressRef,
  pointerLookRef,
  activeScene,
  characterUrl,
  reducedMotion,
  isLowPower,
  cakeReveal,
  candlesLit,
  cakeCut,
  overrideAnim,
  onBlowCandle,
  onCutCake,
  onSelectPhoto,
  onMissingCharacter,
  onRigReport,
}) => {
  const { camera, size } = useThree();
  const characterHolderRef = useRef<THREE.Group>(null);
  const lastAnimRef = useRef<CharacterAnimationState>('walking');
  const [timelineAnim, setTimelineAnim] = useState<CharacterAnimationState>('walking');
  const lookVecRef = useRef({ x: 0, y: 0 });
  const lookAtVec = useMemo(() => new THREE.Vector3(0, 1.05, -22.6), []);
  const orbitPosVec = useMemo(() => new THREE.Vector3(), []);

  const isPortrait = size.width / Math.max(1, size.height) < 0.95;

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const evaluated = evaluateStoryFrame(progressRef.current, isPortrait);
    const damp = reducedMotion ? 1 : 1 - Math.exp(-6.5 * delta);

    const targetCamPos = evaluated.camPos.clone();

    // Silky-smooth orbital sweep entry/exit blend in Scene 4 (Dance Party) with zero snap
    const p = evaluated.progress;
    const orbitIn = THREE.MathUtils.smoothstep(p, 0.65, 0.685);
    const orbitOut = 1 - THREE.MathUtils.smoothstep(p, 0.805, 0.84);
    const orbitBlend = reducedMotion ? 0 : orbitIn * orbitOut;
    if (orbitBlend > 0.001) {
      const orbitAngle = ((p - 0.65) / 0.19) * Math.PI * 1.45;
      const radius = isPortrait ? 5.1 : 3.65;
      orbitPosVec.set(
        Math.sin(orbitAngle) * radius,
        (isPortrait ? 1.82 : 1.62) + Math.sin(state.clock.elapsedTime * 0.8) * 0.07,
        2.5 + Math.cos(orbitAngle) * radius
      );
      targetCamPos.lerp(orbitPosVec, orbitBlend);
    }

    if (!isLowPower && !reducedMotion && orbitBlend < 0.25) {
      targetCamPos.x += pointerLookRef.current.x * 0.12;
      targetCamPos.y += pointerLookRef.current.y * 0.06;
    }

    camera.position.lerp(targetCamPos, damp);
    lookAtVec.lerp(evaluated.camLookAt, damp);
    camera.lookAt(lookAtVec);

    const pCam = camera as THREE.PerspectiveCamera;
    if (pCam.isPerspectiveCamera && Math.abs(pCam.fov - evaluated.fov) > 0.05) {
      pCam.fov = THREE.MathUtils.lerp(pCam.fov, evaluated.fov, damp);
      pCam.updateProjectionMatrix();
    }

    if (characterHolderRef.current) {
      characterHolderRef.current.position.lerp(evaluated.charPos, damp * 1.25);
      characterHolderRef.current.rotation.y = THREE.MathUtils.lerp(
        characterHolderRef.current.rotation.y,
        evaluated.charRotY,
        damp * 1.25
      );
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
      />

      {/* Continuous subtle walkway connecting all 5 scenes */}
      <mesh position={[0, -0.02, -8.5]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[14, 46]} />
        <meshStandardMaterial color="#0b0f29" roughness={0.92} />
      </mesh>

      <Suspense fallback={null}>
        <group ref={characterHolderRef} position={[0, 0, -23.4]}>
          <BoyCharacter
            modelUrl={characterUrl}
            animationState={activeAnim}
            lookTarget={lookVecRef.current}
            castShadow={!isLowPower}
            onMissingAsset={onMissingCharacter}
            onRigReport={onRigReport}
          />
        </group>

        <Scene1Adventure reducedMotion={reducedMotion} isLowPower={isLowPower} />
        <Scene2Memories
          reducedMotion={reducedMotion}
          isPortrait={isPortrait}
          onSelectPhoto={onSelectPhoto}
        />
        <Scene3BirthdayCake
          cakeReveal={cakeReveal}
          litStates={candlesLit}
          cakeCut={cakeCut}
          onBlowCandle={onBlowCandle}
          onCutCake={onCutCake}
          reducedMotion={reducedMotion}
        />
        <Scene4DanceParty
          confettiActive={activeScene === 4}
          reducedMotion={reducedMotion}
          isLowPower={isLowPower}
        />
        <Scene5FinalSurprise
          confettiActive={activeScene === 5}
          reducedMotion={reducedMotion}
          isLowPower={isLowPower}
        />

        {!reducedMotion && (
          <Sparkles
            count={isLowPower ? 35 : 85}
            scale={[10, 5, 34]}
            position={[0, 2.2, -9]}
            size={2.2}
            speed={0.3}
            color="#fde047"
          />
        )}
      </Suspense>

      <CinematicPostProcessing enabled={!reducedMotion} isLowPower={isLowPower} bloomIntensity={0.42} />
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
  const pointerLookRef = useRef({ x: 0, y: 0 });
  const manualOverrideRef = useRef<{ blown: boolean; cut: boolean }>({ blown: false, cut: false });
  const prevLitCountRef = useRef(0);
  const actionTimersRef = useRef<number[]>([]);
  const finaleBurstTriggeredRef = useRef(false);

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
  const [scrollPct, setScrollPct] = useState(0);
  const [cakeReveal, setCakeReveal] = useState(0);
  const [candlesLit, setCandlesLit] = useState<boolean[]>([false, false, false, false, false]);
  const [cakeCut, setCakeCut] = useState(false);
  const [overrideAnim, setOverrideAnim] = useState<CharacterAnimationState | null>(null);
  const [characterVariant, setCharacterVariant] = useState<CharacterVariantKey>('boy');
  const [isPlayingFilm, setIsPlayingFilm] = useState(!reducedMotion);
  const [showCaptions, setShowCaptions] = useState(true);
  const [soundState, setSoundState] = useState<SoundState>(() => soundEngine.getState());
  const [missingCharPath, setMissingCharPath] = useState<string | null>(null);
  const [rigReady, setRigReady] = useState(false);

  // Modals: Single Photo Lightbox + Memories Vault (Photos + Personal Video Reels)
  const [selectedPhoto, setSelectedPhoto] = useState<FloatingPhotoFrameItem | null>(null);
  const [galleryVaultOpen, setGalleryVaultOpen] = useState(false);
  const [vaultTab, setVaultTab] = useState<'photos' | 'videos'>('photos');

  useEffect(() => {
    return soundEngine.subscribe(setSoundState);
  }, []);

  // Ensure background audio cleanly resumes if modal closes
  useEffect(() => {
    if (!galleryVaultOpen) {
      soundEngine.setExternalPaused(false);
    }
  }, [galleryVaultOpen]);

  // Lenis smooth cinematic scrolling + GSAP ScrollTrigger sync
  useEffect(() => {
    const rootEl = scrollRootRef.current;
    if (!rootEl) return;

    const lenis = new Lenis({
      duration: reducedMotion ? 0.1 : 1.15,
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
        scrub: reducedMotion ? 0.08 : 0.85,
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
              if (frame.litTargetCount > prevLitCountRef.current && !soundState.isMuted) {
                soundEngine.playSparkle(frame.litTargetCount);
              }
              prevLitCountRef.current = frame.litTargetCount;
              setCandlesLit(Array.from({ length: 5 }, (_, i) => i < frame.litTargetCount));
            }
          }

          if (!manualOverrideRef.current.cut && p >= 0.62) {
            setCakeCut(true);
          } else if (!manualOverrideRef.current.cut && p < 0.59) {
            setCakeCut(false);
          }

          if (p >= 0.93 && !finaleBurstTriggeredRef.current) {
            finaleBurstTriggeredRef.current = true;
            launchSurpriseExplosion();
          } else if (p < 0.85) {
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
  }, [reducedMotion, soundState.isMuted]);

  // Cinema Auto-Play Director Reel: smoothly advances story like a continuous 3D movie
  useEffect(() => {
    if (!isPlayingFilm || reducedMotion || !isPageVisible || galleryVaultOpen || selectedPhoto) {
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
  }, [isPlayingFilm, reducedMotion, isPageVisible, galleryVaultOpen, selectedPhoto]);

  // Pause auto-play immediately when user manually wheels or touches screen to scrub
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

  // Keyboard support for Photo Lightbox
  useEffect(() => {
    if (!selectedPhoto) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedPhoto(null);
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const idx = CURATED_PHOTOS.findIndex(
          (p) => p.id === selectedPhoto.id || p.src === selectedPhoto.fullSrc
        );
        if (idx < 0) return;
        const delta = e.key === 'ArrowRight' ? 1 : -1;
        const target = CURATED_PHOTOS[(idx + delta + CURATED_PHOTOS.length) % CURATED_PHOTOS.length];
        setSelectedPhoto({
          id: target.id,
          photoSrc: target.thumbSrc,
          fullSrc: target.src,
          title: target.title,
          caption: target.caption,
          position: [0, 0, 0],
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedPhoto]);

  const scrollToProgress = useCallback(
    (progress: number, immediate = false) => {
      const rootEl = scrollRootRef.current;
      if (!rootEl) return;
      const clamped = Math.min(1, Math.max(0, progress));
      const maxScroll = Math.max(1, rootEl.scrollHeight - window.innerHeight);
      const targetY = Math.round(clamped * maxScroll);
      if (lenisRef.current) {
        lenisRef.current.scrollTo(targetY, { immediate: immediate || reducedMotion, duration: 0.95 });
      } else {
        window.scrollTo({ top: targetY, behavior: immediate || reducedMotion ? 'auto' : 'smooth' });
      }
    },
    [reducedMotion]
  );

  const scrollToScene = (sceneId: StorySceneId) => {
    const meta = STORY_SCENES.find((s) => s.id === sceneId);
    if (!meta) return;
    setIsPlayingFilm(false);
    scrollToProgress(meta.previewProgress);
  };

  const handleTogglePlayFilm = () => {
    if (reducedMotion) return;
    if (!soundState.isPlaying && !soundState.isMuted) {
      soundEngine.startMusic();
    }
    if (scrollPct >= 99) {
      handleResetCake();
      scrollToProgress(0, true);
      setIsPlayingFilm(true);
      return;
    }
    setIsPlayingFilm((p) => !p);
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

  const handleSelectPhoto = useCallback((item: FloatingPhotoFrameItem) => {
    setSelectedPhoto(item);
  }, []);

  const handleToggleSound = () => {
    soundEngine.toggleMute();
  };

  const handleCycleStyle = () => {
    setCharacterVariant((prev) => {
      const idx = CHARACTER_STYLE_OPTIONS.findIndex((o) => o.key === prev);
      return CHARACTER_STYLE_OPTIONS[(idx + 1) % CHARACTER_STYLE_OPTIONS.length].key;
    });
  };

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
  const activeStyle =
    CHARACTER_STYLE_OPTIONS.find((o) => o.key === characterVariant) ?? CHARACTER_STYLE_OPTIONS[0];
  const currentLyric =
    soundState.isPlaying && !soundState.isMuted && showCaptions
      ? getLyricAtTime(soundState.songTime)
      : null;

  const currentPhotoIdx = selectedPhoto
    ? CURATED_PHOTOS.findIndex((p) => p.id === selectedPhoto.id || p.src === selectedPhoto.fullSrc)
    : -1;

  return (
    <div
      ref={scrollRootRef}
      tabIndex={-1}
      onPointerMove={(e) => {
        if (isLowPower || reducedMotion) return;
        pointerLookRef.current.x = (e.clientX / window.innerWidth) * 2 - 1;
        pointerLookRef.current.y = -((e.clientY / window.innerHeight) * 2 - 1);
      }}
      className="relative w-full h-[560vh] bg-[#090d26] text-white select-none"
    >
      {/* Persistent Sticky 3D Movie Canvas */}
      <div className="sticky top-0 h-[100dvh] w-full overflow-hidden">
        <WebGLErrorBoundary
          fallback={
            <div className="flex h-full flex-col items-center justify-center bg-[#120826] p-6 text-center">
              <h1 className="font-fredoka text-3xl rainbow-text">HAPPY BIRTHDAY SWAPNIL!</h1>
              <p className="mt-2 text-sm text-purple-200">
                WebGL could not initialize. You can still browse Swapnil’s 87 birthday memories below.
              </p>
              <button
                type="button"
                onClick={() => setGalleryVaultOpen(true)}
                className="mt-4 rounded-full bg-amber-400 px-5 py-2 text-sm font-bold text-slate-950"
              >
                Open Memories Vault
              </button>
            </div>
          }
        >
          <Canvas
            shadows={!isLowPower}
            dpr={isLowPower ? [1, 1.25] : [1, 1.5]}
            camera={{ position: [1.1, 1.85, -18.2], fov: 44, near: 0.1, far: 80 }}
            frameloop={!isPageVisible ? 'demand' : 'always'}
            gl={{
              antialias: true,
              powerPreference: 'high-performance',
              toneMapping: !reducedMotion && !isLowPower ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping,
              toneMappingExposure: 1.06,
            }}
          >
            <StoryWorld3D
              progressRef={progressRef}
              pointerLookRef={pointerLookRef}
              activeScene={activeScene}
              characterUrl={activeStyle.path}
              reducedMotion={reducedMotion}
              isLowPower={isLowPower}
              cakeReveal={cakeReveal}
              candlesLit={candlesLit}
              cakeCut={cakeCut}
              overrideAnim={overrideAnim}
              onBlowCandle={handleBlowSingleCandle}
              onCutCake={handleCutCake}
              onSelectPhoto={handleSelectPhoto}
              onMissingCharacter={handleMissingChar}
              onRigReport={handleRigReport}
            />
          </Canvas>
        </WebGLErrorBoundary>

        {/* Subtle Cinema Vignette Framing */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-32 sm:h-40 bg-gradient-to-b from-[#070618]/85 via-[#070618]/35 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-48 sm:h-52 bg-gradient-to-t from-[#070618]/90 via-[#070618]/45 to-transparent"
        />

        {/* Mobile-Responsive Floating Header Controls */}
        <div className="fixed left-2.5 right-2.5 sm:left-4 sm:right-4 top-[max(0.75rem,env(safe-area-inset-top))] z-30 flex items-start justify-between gap-2 pointer-events-none">
          {/* Chapter Progress & Quick Jump */}
          <div className="pointer-events-auto min-w-0 flex-1 max-w-[225px] sm:max-w-sm rounded-2xl border border-white/15 bg-slate-950/75 px-3 py-2 backdrop-blur-md">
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
            <div className="mt-1.5 flex items-center gap-1.5">
              {STORY_SCENES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => scrollToScene(s.id)}
                  aria-label={`Jump to ${s.tag}`}
                  className={`h-2 rounded-full transition-all ${
                    activeScene === s.id
                      ? 'w-6 bg-amber-300'
                      : 'w-2 bg-white/30 hover:bg-white/60'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Right Compact Touch-Friendly Action Cluster */}
          <div className="pointer-events-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => {
                setIsPlayingFilm(false);
                setGalleryVaultOpen(true);
              }}
              aria-label="Open 87 Memories & Video Reels"
              className="flex h-9 sm:h-10 items-center gap-1.5 rounded-full border border-white/20 bg-slate-950/75 px-2.5 sm:px-3.5 text-xs font-medium text-sky-200 backdrop-blur-md transition hover:border-sky-300/60 active:scale-95"
            >
              <Images className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Memories (87)</span>
              <span className="sm:hidden text-[11px] font-semibold">87</span>
            </button>
            <button
              type="button"
              onClick={handleToggleSound}
              aria-label={soundState.isMuted ? 'Unmute music' : 'Mute music'}
              className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full border border-white/20 bg-slate-950/75 text-amber-200 backdrop-blur-md transition hover:border-amber-300/60 active:scale-95"
            >
              {soundState.isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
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

        {/* Bottom Cinema Story Overlay + Interactive Film Bar */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center px-3 sm:px-4 pb-[max(0.85rem,env(safe-area-inset-bottom))] text-center">
          {/* Synced Musical Cinema Subtitle Pill */}
          <AnimatePresence mode="wait">
            {currentLyric && (
              <motion.div
                key={currentLyric.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.3 }}
                className="mb-2 max-w-[92vw] sm:max-w-lg rounded-2xl border border-white/15 bg-slate-950/70 px-3.5 py-1.5 backdrop-blur-md shadow-lg"
              >
                <p
                  className="font-baloo text-xs sm:text-sm font-bold leading-snug"
                  style={{ color: currentLyric.accentColor }}
                >
                  {currentLyric.hinglish}
                </p>
                <p className="text-[10px] sm:text-xs text-slate-200/85 line-clamp-1">
                  {currentLyric.english}
                </p>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Scene Title & Subtitle */}
          <AnimatePresence mode="wait">
            <motion.div
              key={activeScene}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.4 }}
              className="max-w-2xl px-1"
            >
              {activeScene === 5 ? (
                <>
                  <h1 className="font-fredoka text-2xl sm:text-5xl md:text-6xl font-bold tracking-tight drop-shadow-[0_6px_26px_rgba(0,0,0,0.75)]">
                    <span className="rainbow-text">HAPPY BIRTHDAY SWAPNIL!</span>
                  </h1>
                  <p className="mt-1.5 sm:mt-2 mx-auto max-w-xl font-poppins text-[11px] sm:text-sm md:text-base text-amber-100/95 leading-relaxed drop-shadow-[0_2px_12px_rgba(0,0,0,0.85)]">
                    On 3 January, here is to every adventure you chase, every laugh you spark, and a year overflowing with health, courage, and dreams coming true!
                  </p>
                </>
              ) : (
                <>
                  <h2 className="font-fredoka text-xl sm:text-3xl md:text-4xl font-bold text-white drop-shadow-[0_4px_20px_rgba(0,0,0,0.8)]">
                    {activeMeta.title}
                  </h2>
                  <p className="mt-0.5 sm:mt-1 font-poppins text-[11px] sm:text-sm text-purple-100/85 drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
                    {activeMeta.subtitle}
                  </p>
                </>
              )}
            </motion.div>
          </AnimatePresence>

          {/* Scene 3 Interactive Birthday Cake Controls */}
          {activeScene === 3 && (
            <div className="pointer-events-auto mt-2.5 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={handleBlowCandles}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-sky-400 px-3.5 sm:px-4 py-1.5 text-xs sm:text-sm font-baloo font-bold text-slate-950 shadow-lg transition hover:bg-sky-300 active:scale-95"
              >
                <Wind className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                <span>BLOW CANDLES</span>
              </button>
              <button
                type="button"
                onClick={handleCutCake}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-gradient-to-r from-pink-500 via-rose-500 to-amber-400 px-4 sm:px-5 py-1.5 text-xs sm:text-sm font-baloo font-bold text-white shadow-[0_10px_30px_rgba(236,72,153,0.45)] transition hover:scale-105 active:scale-95"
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
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-full border border-white/25 bg-slate-950/75 px-3 py-1.5 text-xs font-medium text-amber-200 backdrop-blur-md active:scale-95"
                >
                  <Flame className="h-3.5 w-3.5" />
                  <span>Relight</span>
                </button>
              )}
            </div>
          )}

          {/* Scene 4 Dance Party Quick Cheer */}
          {activeScene === 4 && (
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

          {/* Scene 5 Replay / Celebrate Again Actions */}
          {activeScene === 5 && (
            <div className="pointer-events-auto mt-2.5 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  handleResetCake();
                  scrollToProgress(0, true);
                  if (!reducedMotion) setIsPlayingFilm(true);
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-gradient-to-r from-pink-500 via-amber-400 to-sky-400 px-4 sm:px-5 py-1.5 text-xs sm:text-sm font-baloo font-bold text-slate-950 shadow-xl transition hover:scale-105 active:scale-95"
              >
                <RotateCcw className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                <span>REPLAY MOVIE</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  launchFireworksSalvo();
                  setOverrideAnim('celebrating');
                  scheduleActionTimeout(() => setOverrideAnim(null), 2200);
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-amber-300/45 bg-slate-950/75 px-4 py-1.5 text-xs sm:text-sm font-baloo font-bold text-amber-200 backdrop-blur-md transition hover:bg-amber-400/20 active:scale-95"
              >
                <SparkleIcon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                <span>CELEBRATE AGAIN</span>
              </button>
            </div>
          )}

          {/* Interactive Cinema Timeline Scrubber & Director Bar */}
          <div className="pointer-events-auto mt-3 flex w-full max-w-lg items-center gap-2 rounded-full border border-white/15 bg-slate-950/80 px-2.5 py-1.5 backdrop-blur-md shadow-xl">
            <button
              type="button"
              onClick={handleTogglePlayFilm}
              disabled={reducedMotion}
              aria-label={isPlayingFilm ? 'Pause 3D cinema reel' : 'Play 3D cinema reel'}
              className="flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-gradient-to-r from-pink-500 to-amber-400 px-3 text-[11px] sm:text-xs font-baloo font-bold text-slate-950 transition hover:brightness-110 active:scale-95 disabled:opacity-45"
            >
              {isPlayingFilm ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{isPlayingFilm ? 'Pause' : scrollPct >= 99 ? 'Replay' : 'Play Film'}</span>
            </button>

            <input
              type="range"
              min={0}
              max={1000}
              value={Math.round(progressRef.current * 1000)}
              aria-label="Scrub birthday 3D movie timeline"
              onChange={(e) => {
                setIsPlayingFilm(false);
                scrollToProgress(Number(e.target.value) / 1000, true);
              }}
              className="h-2 min-w-0 flex-1 cursor-pointer appearance-none rounded-full bg-white/20 accent-amber-300"
            />

            <button
              type="button"
              onClick={() => setShowCaptions((c) => !c)}
              aria-label={showCaptions ? 'Hide lyric captions' : 'Show lyric captions'}
              title={showCaptions ? 'Hide Captions' : 'Show Captions'}
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition active:scale-95 ${
                showCaptions
                  ? 'border-amber-300/60 bg-amber-400/20 text-amber-200'
                  : 'border-white/15 bg-white/5 text-slate-400'
              }`}
            >
              <Captions className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={handleCycleStyle}
              aria-label={`Switch Swapnil outfit style (Current: ${activeStyle.label})`}
              title={`Look: ${activeStyle.label}`}
              className="flex h-8 shrink-0 items-center gap-1 rounded-full border border-white/15 bg-white/5 px-2.5 text-[11px] font-medium text-sky-200 transition hover:bg-white/15 active:scale-95"
            >
              <Shirt className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden xs:inline sm:inline">{activeStyle.label.split(' ')[0]}</span>
            </button>
          </div>

          {missingCharPath && !rigReady && (
            <p className="mt-1.5 rounded-full border border-amber-300/25 bg-slate-950/75 px-3 py-0.5 text-[10px] text-amber-200/85">
              Awaiting external character GLB: <code>{missingCharPath}</code>
            </p>
          )}
        </div>
      </div>

      {/* Scroll-trigger pacing zones (invisible layout guides, zero scroll locking) */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        {STORY_SCENES.map((s) => (
          <div key={s.id} data-story-scene={s.id} className="h-[112vh] w-full" />
        ))}
      </div>

      {/* Scene 2 Single Photo Inspection Lightbox */}
      {selectedPhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-4 backdrop-blur-md"
          onClick={() => setSelectedPhoto(null)}
        >
          <div
            className="relative w-full max-w-lg rounded-3xl border border-white/20 bg-slate-950/95 p-3.5 sm:p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setSelectedPhoto(null)}
              aria-label="Close photo"
              className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur hover:bg-white/20"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src={selectedPhoto.fullSrc ?? selectedPhoto.photoSrc}
              alt={selectedPhoto.title ?? 'Swapnil Memory'}
              className="max-h-[62dvh] w-full rounded-2xl object-contain bg-black/40"
            />
            <div className="mt-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-fredoka text-base sm:text-lg text-amber-200 truncate">
                  {selectedPhoto.title ?? 'Birthday Memory'}
                </p>
                <p className="text-xs text-slate-300 line-clamp-2">{selectedPhoto.caption}</p>
              </div>
              {currentPhotoIdx >= 0 && (
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Previous photo"
                    onClick={() => {
                      const prev =
                        CURATED_PHOTOS[(currentPhotoIdx - 1 + CURATED_PHOTOS.length) % CURATED_PHOTOS.length];
                      setSelectedPhoto({
                        id: prev.id,
                        photoSrc: prev.thumbSrc,
                        fullSrc: prev.src,
                        title: prev.title,
                        caption: prev.caption,
                        position: [0, 0, 0],
                      });
                    }}
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 active:scale-95"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next photo"
                    onClick={() => {
                      const next = CURATED_PHOTOS[(currentPhotoIdx + 1) % CURATED_PHOTOS.length];
                      setSelectedPhoto({
                        id: next.id,
                        photoSrc: next.thumbSrc,
                        fullSrc: next.src,
                        title: next.title,
                        caption: next.caption,
                        position: [0, 0, 0],
                      });
                    }}
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 active:scale-95"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Memories Vault Modal (87 Photos + 5 Personal Video Reels) */}
      {galleryVaultOpen && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-[#080414]/95 p-3 sm:p-6 backdrop-blur-xl"
          onClick={() => setGalleryVaultOpen(false)}
        >
          <div
            className="mx-auto flex h-full w-full max-w-5xl flex-col rounded-3xl border border-white/15 bg-slate-950/90 p-3.5 sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div>
                <h2 className="font-fredoka text-lg sm:text-2xl text-amber-200">
                  Swapnil’s Birthday Memories
                </h2>
                <p className="text-[11px] sm:text-xs text-slate-300">
                  87 curated photographs &amp; 5 personal video reels
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex rounded-full border border-white/15 bg-white/5 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.setExternalPaused(false);
                      setVaultTab('photos');
                    }}
                    className={`flex items-center gap-1 rounded-full px-3 py-1 transition ${
                      vaultTab === 'photos' ? 'bg-amber-400 font-semibold text-slate-950' : 'text-slate-200'
                    }`}
                  >
                    <Images className="h-3.5 w-3.5" />
                    <span>Photos (87)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setVaultTab('videos')}
                    className={`flex items-center gap-1 rounded-full px-3 py-1 transition ${
                      vaultTab === 'videos' ? 'bg-sky-400 font-semibold text-slate-950' : 'text-slate-200'
                    }`}
                  >
                    <Film className="h-3.5 w-3.5" />
                    <span>Reels ({PERSONAL_VIDEO_REELS.length})</span>
                  </button>
                </div>
                <button
                  type="button"
                  aria-label="Close memories gallery"
                  onClick={() => setGalleryVaultOpen(false)}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div
              data-lenis-prevent
              className="mt-3 sm:mt-4 flex-1 min-h-0 overflow-y-auto overscroll-contain pr-1"
            >
              {vaultTab === 'photos' ? (
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2 sm:gap-2.5">
                  {CURATED_PHOTOS.map((photo) => (
                    <button
                      key={photo.id}
                      type="button"
                      onClick={() => {
                        setGalleryVaultOpen(false);
                        setSelectedPhoto({
                          id: photo.id,
                          photoSrc: photo.thumbSrc,
                          fullSrc: photo.src,
                          title: photo.title,
                          caption: photo.caption,
                          position: [0, 0, 0],
                        });
                      }}
                      className="group relative aspect-square overflow-hidden rounded-xl border border-white/10 bg-slate-900"
                    >
                      <img
                        src={photo.thumbSrc}
                        alt={photo.title}
                        loading="lazy"
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      />
                    </button>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {PERSONAL_VIDEO_REELS.map((reel) => (
                    <div
                      key={reel.id}
                      className="overflow-hidden rounded-2xl border border-white/15 bg-slate-900/90 p-3"
                    >
                      <video
                        src={reel.src}
                        poster={reel.posterPhoto}
                        controls
                        playsInline
                        preload="metadata"
                        onPlay={() => soundEngine.setExternalPaused(true)}
                        onPause={() => soundEngine.setExternalPaused(false)}
                        onEnded={() => soundEngine.setExternalPaused(false)}
                        className="aspect-video w-full rounded-xl bg-black object-cover"
                      />
                      <p className="mt-2 font-fredoka text-base text-amber-200">{reel.title}</p>
                      <p className="text-xs text-slate-300">{reel.subtitle}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CelebrationStoryPage;
