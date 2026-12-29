import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, Volume2, VolumeX } from 'lucide-react';
import * as THREE from 'three';
import { PalaceCurtainIntro } from '../components/PalaceCurtainIntro';
import { WebGLErrorBoundary } from '../components/shared/WebGLErrorBoundary';
import { type CharacterRigReport } from '../scene/character/BoyCharacterController';
import { IntroScene3D, type IntroStoryBeat } from '../scene/scenes/IntroScene3D';
import { launchSurpriseExplosion } from '../utils/confettiFX';
import { soundEngine } from '../utils/soundEngine';

export interface HomeIntroPageProps {
  onEnterCelebration: () => void;
  reducedMotion: boolean;
  isPageVisible: boolean;
  isLowPower: boolean;
}

export const HomeIntroPage: React.FC<HomeIntroPageProps> = ({
  onEnterCelebration,
  reducedMotion,
  isPageVisible,
  isLowPower,
}) => {
  const [beat, setBeat] = useState<IntroStoryBeat>(reducedMotion ? 'ready' : 'entering');
  const [curtainOpened, setCurtainOpened] = useState(reducedMotion);
  const [voiceUnlocked, setVoiceUnlocked] = useState(false);
  const [photoCaption, setPhotoCaption] = useState<string | null>(null);
  const [celebrating, setCelebrating] = useState(false);
  const [fadingOut, setFadingOut] = useState(false);
  const [muted, setMuted] = useState(false);
  const [missingCharPath, setMissingCharPath] = useState<string | null>(null);
  const [rigReady, setRigReady] = useState(false);

  const pointerLookRef = useRef({ x: 0, y: 0 });
  const navTimerRef = useRef<number | null>(null);
  const fadeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (navTimerRef.current !== null) window.clearTimeout(navTimerRef.current);
      if (fadeTimerRef.current !== null) window.clearTimeout(fadeTimerRef.current);
      soundEngine.stopVoiceIntro();
    };
  }, []);

  // Attempt deep male royal narrator voiceover as the dark palace curtains open;
  // if browser autoplay requires a gesture, unlock cleanly on first tap anywhere.
  useEffect(() => {
    if (reducedMotion) return;
    let cancelled = false;

    const tryStartNarrator = async () => {
      const ok = await soundEngine.playVoiceIntro();
      if (!cancelled && ok) {
        setVoiceUnlocked(true);
      }
    };

    const timer = window.setTimeout(() => {
      void tryStartNarrator();
    }, 200);

    const onFirstGesture = () => {
      void tryStartNarrator();
    };
    window.addEventListener('pointerdown', onFirstGesture, { once: true, passive: true });
    window.addEventListener('touchstart', onFirstGesture, { once: true, passive: true });

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('touchstart', onFirstGesture);
    };
  }, [reducedMotion]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isLowPower || reducedMotion) return;
    pointerLookRef.current.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointerLookRef.current.y = -((e.clientY / window.innerHeight) * 2 - 1);
  };

  const handleBeatChange = useCallback((nextBeat: IntroStoryBeat) => {
    setBeat(nextBeat);
  }, []);

  const handleMissingCharacter = useCallback((path: string) => {
    setMissingCharPath(path);
  }, []);

  const handleRigReport = useCallback((report: CharacterRigReport) => {
    if (report.hasSkeleton) {
      setMissingCharPath(null);
      setRigReady(true);
    }
  }, []);

  const handleCurtainOpened = useCallback(() => {
    setCurtainOpened(true);
  }, []);

  const handleUnlockVoice = useCallback(() => {
    void soundEngine.playVoiceIntro().then((ok) => {
      if (ok) setVoiceUnlocked(true);
    });
  }, []);

  const handleEnterClick = () => {
    if (celebrating) return;
    setCelebrating(true);
    soundEngine.stopVoiceIntro();
    if (!muted) {
      soundEngine.startMusic();
      soundEngine.playUnwrap();
    }
    launchSurpriseExplosion();

    if (navTimerRef.current !== null) {
      window.clearTimeout(navTimerRef.current);
    }
    navTimerRef.current = window.setTimeout(() => {
      setFadingOut(true);
      fadeTimerRef.current = window.setTimeout(() => {
        onEnterCelebration();
      }, 420);
    }, 1050);
  };

  const handleToggleSound = () => {
    soundEngine.toggleMute();
    setMuted((prev) => !prev);
  };

  const showDateBadge = curtainOpened || reducedMotion;
  const showMainTitle = curtainOpened || reducedMotion;
  const showSubtitle =
    curtainOpened &&
    (beat === 'looking_photos' ||
      beat === 'approaching_cake' ||
      beat === 'interacting_cake' ||
      beat === 'waving' ||
      beat === 'ready' ||
      beat === 'celebrating' ||
      reducedMotion);

  return (
    <div
      onPointerMove={handlePointerMove}
      onTouchMove={(e) => {
        if (reducedMotion || e.touches.length === 0) return;
        const touch = e.touches[0];
        pointerLookRef.current.x = (touch.clientX / window.innerWidth) * 2 - 1;
        pointerLookRef.current.y = -((touch.clientY / window.innerHeight) * 2 - 1);
      }}
      className="relative h-[100dvh] w-full overflow-hidden bg-[#090e26] text-white select-none touch-none"
    >
      {/* Full-Screen 3D Introduction Canvas */}
      <div className="absolute inset-0">
        <WebGLErrorBoundary
          fallback={
            <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-b from-[#160b2e] via-[#2b1055] to-[#120826] p-6 text-center">
              <p className="font-baloo text-sm tracking-[0.25em] text-amber-300">3 JANUARY</p>
              <h1 className="mt-2 font-pacifico text-4xl sm:text-6xl rainbow-text">
                HEY! IT&apos;S SWAPNIL&apos;S DAY!
              </h1>
              <p className="mt-3 font-fredoka text-lg text-sky-200">LET&apos;S CELEBRATE!</p>
            </div>
          }
        >
          <Canvas
            shadows={!isLowPower ? 'soft' : true}
            dpr={isLowPower ? [1, 1.35] : [1, 2]}
            camera={{ position: [-0.2, 1.55, 3.85], fov: 40, near: 0.1, far: 60 }}
            frameloop={!isPageVisible ? 'demand' : 'always'}
            gl={{
              antialias: true,
              powerPreference: 'high-performance',
              toneMapping: THREE.ACESFilmicToneMapping,
              toneMappingExposure: 1.08,
            }}
          >
            <IntroScene3D
              celebrating={celebrating}
              reducedMotion={reducedMotion}
              isLowPower={isLowPower}
              pointerLookRef={pointerLookRef}
              onBeatChange={handleBeatChange}
              onSelectPhotoCaption={setPhotoCaption}
              onMissingCharacter={handleMissingCharacter}
              onRigReport={handleRigReport}
            />
          </Canvas>
        </WebGLErrorBoundary>
      </div>

      {/* Subtle top & bottom cinema letterbox vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-48 sm:h-56 bg-gradient-to-b from-[#0b0519]/85 via-[#0b0519]/35 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-40 sm:h-44 bg-gradient-to-t from-[#0b0519]/90 via-[#0b0519]/40 to-transparent"
      />

      {/* Single Minimal Audio Button */}
      <button
        type="button"
        onClick={handleToggleSound}
        aria-label={muted ? 'Unmute celebration audio' : 'Mute celebration audio'}
        className="fixed right-3 sm:right-5 top-[max(0.85rem,env(safe-area-inset-top))] z-30 flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-slate-950/60 text-amber-200 backdrop-blur-md transition hover:scale-105 hover:border-amber-300/60 active:scale-95"
      >
        {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
      </button>

      {/* Minimal Cinematic Intro Typography (Safe-area & non-overlapping on 360px+ mobile) */}
      <header className="pointer-events-none relative z-20 flex flex-col items-center px-4 pt-[max(3.4rem,env(safe-area-inset-top))] sm:pt-8 text-center">
        <AnimatePresence>
          {showDateBadge && (
            <motion.div
              initial={{ opacity: 0, y: -12, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
              className="inline-flex items-center gap-2 rounded-full border border-amber-300/45 bg-slate-950/55 px-3.5 sm:px-4 py-1 text-[11px] sm:text-sm font-baloo font-extrabold tracking-[0.22em] sm:tracking-[0.26em] text-amber-200 backdrop-blur-md shadow-lg"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              <span>3 JANUARY</span>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {showMainTitle && (
            <motion.h1
              initial={{ opacity: 0, y: 18, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
              className="mt-2.5 sm:mt-3 font-fredoka text-[1.65rem] leading-[1.12] sm:text-5xl md:text-6xl font-bold tracking-tight text-white drop-shadow-[0_6px_28px_rgba(0,0,0,0.65)] max-w-[94vw]"
            >
              <span className="rainbow-text">HEY! IT&apos;S SWAPNIL&apos;S DAY!</span>
            </motion.h1>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {showSubtitle && (
            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
              className="mt-1.5 sm:mt-2 font-baloo text-xs sm:text-xl font-semibold tracking-[0.22em] text-sky-200 drop-shadow-[0_2px_14px_rgba(0,0,0,0.7)]"
            >
              LET&apos;S CELEBRATE!
            </motion.p>
          )}
        </AnimatePresence>
      </header>

      {/* Bottom Interactive Caption & Primary CTA */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2 px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <AnimatePresence>
          {photoCaption && (
            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="rounded-full border border-amber-300/35 bg-slate-950/75 px-4 py-1 text-xs font-medium text-amber-200 backdrop-blur-md"
            >
              {photoCaption}
            </motion.p>
          )}
        </AnimatePresence>
        {missingCharPath && !rigReady && (
          <p className="rounded-full border border-amber-300/30 bg-slate-950/70 px-3 py-1 text-[10px] sm:text-[11px] text-amber-200/90 backdrop-blur-md">
            Awaiting character GLB: <code>{missingCharPath}</code>
          </p>
        )}
        {(curtainOpened || reducedMotion) && (
          <motion.button
            type="button"
            onClick={handleEnterClick}
            disabled={celebrating}
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.25 }}
            whileHover={{ scale: celebrating ? 1 : 1.05 }}
            whileTap={{ scale: celebrating ? 1 : 0.96 }}
            className="pointer-events-auto animate-pulse-glow group relative inline-flex items-center gap-3 overflow-hidden rounded-full bg-gradient-to-r from-pink-500 via-amber-400 to-sky-400 p-[2px] shadow-[0_14px_40px_rgba(236,72,153,0.45)] disabled:opacity-90"
          >
            <span className="flex items-center gap-2.5 rounded-full bg-[#130829]/90 px-5 py-3 sm:px-9 sm:py-3.5 font-baloo text-sm sm:text-lg font-bold tracking-wider text-white transition-colors duration-300 group-hover:bg-transparent group-hover:text-slate-950">
              <Sparkles className="h-4 w-4 sm:h-5 sm:w-5 text-amber-300 transition-colors group-hover:text-slate-950" />
              <span>{celebrating ? 'STARTING 3D MOVIE...' : 'ENTER THE CELEBRATION'}</span>
            </span>
          </motion.button>
        )}
      </div>

      {/* Opening Palace Curtain + Golden Particles + Deep Male Voiceover Sequence */}
      <PalaceCurtainIntro
        reducedMotion={reducedMotion}
        voiceUnlocked={voiceUnlocked}
        isMuted={muted}
        onUnlockVoice={handleUnlockVoice}
        onCurtainOpened={handleCurtainOpened}
      />

      {/* Smooth Cinematic Dissolve Overlay into /celebration */}
      <AnimatePresence>
        {fadingOut && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.42, ease: 'easeInOut' }}
            className="pointer-events-none fixed inset-0 z-50 bg-[#120826]"
          />
        )}
      </AnimatePresence>
    </div>
  );
};

export default HomeIntroPage;
