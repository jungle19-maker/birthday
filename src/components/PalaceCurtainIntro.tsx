import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Volume2 } from 'lucide-react';

export interface PalaceCurtainIntroProps {
  reducedMotion: boolean;
  voiceUnlocked: boolean;
  isMuted: boolean;
  onUnlockVoice: () => void;
  onCurtainOpened?: () => void;
}

interface GoldParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  twinklePhase: number;
  twinkleSpeed: number;
  hue: string;
}

const NARRATION_LINES = [
  { start: 0.2, end: 2.75, text: 'On this magical 3rd of January…' },
  { start: 2.75, end: 5.15, text: 'The royal palace curtains rise…' },
  { start: 5.15, end: 7.75, text: 'To welcome our birthday hero…' },
  { start: 7.75, end: 9.65, text: 'SWAPNIL' },
];

export const PalaceCurtainIntro: React.FC<PalaceCurtainIntroProps> = ({
  reducedMotion,
  voiceUnlocked,
  isMuted,
  onUnlockVoice,
  onCurtainOpened,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [elapsedSec, setElapsedSec] = useState(reducedMotion ? 10 : 0);
  const [finished, setFinished] = useState(reducedMotion);
  const openedNotifiedRef = useRef(false);

  // Wall-clock drive for smooth curtain opening & subtitle timing across 60fps & slower GPUs
  useEffect(() => {
    if (reducedMotion) {
      onCurtainOpened?.();
      setFinished(true);
      return;
    }

    const startMs = performance.now();
    let rafId = 0;

    const tick = () => {
      const sec = (performance.now() - startMs) / 1000;
      setElapsedSec(sec);

      if (sec >= 5.2 && !openedNotifiedRef.current) {
        openedNotifiedRef.current = true;
        onCurtainOpened?.();
      }
      if (sec >= 10.6) {
        setFinished(true);
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [reducedMotion, onCurtainOpened]);

  // High-DPI Swirling Golden Stardust Canvas over Dark Screen & Parting Palace Curtains
  useEffect(() => {
    if (finished || reducedMotion) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let dpr = Math.min(2, window.devicePixelRatio || 1);
    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const palette = ['#fef08a', '#fbbf24', '#f59e0b', '#fde68a', '#ffffff'];
    const count = width < 640 ? 75 : 130;
    const particles: GoldParticle[] = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.45,
      vy: -0.25 - Math.random() * 0.65,
      radius: 1.1 + Math.random() * 2.8,
      alpha: 0.35 + Math.random() * 0.6,
      twinklePhase: Math.random() * Math.PI * 2,
      twinkleSpeed: 1.8 + Math.random() * 2.6,
      hue: palette[i % palette.length],
    }));

    const startMs = performance.now();
    let rafId = 0;

    const render = () => {
      const t = (performance.now() - startMs) / 1000;
      const globalFade = t > 7.6 ? Math.max(0, 1 - (t - 7.6) / 2.2) : 1;

      ctx.clearRect(0, 0, width, height);

      // Subtle golden vertical light shaft widening through parting palace curtains (1.2s -> 6.5s)
      if (t > 1.0) {
        const beamOpen = Math.min(1, Math.max(0, (t - 1.0) / 4.2));
        const beamW = width * (0.04 + beamOpen * 0.72);
        const grad = ctx.createRadialGradient(
          width * 0.5,
          height * 0.48,
          4,
          width * 0.5,
          height * 0.48,
          Math.max(width * 0.48, beamW)
        );
        grad.addColorStop(0, `rgba(253, 224, 71, ${0.28 * (1 - beamOpen * 0.7) * globalFade})`);
        grad.addColorStop(0.5, `rgba(245, 158, 11, ${0.12 * (1 - beamOpen * 0.65) * globalFade})`);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
      }

      for (const p of particles) {
        p.x += p.vx + Math.sin(t * 0.9 + p.twinklePhase) * 0.22;
        p.y += p.vy;
        if (p.y < -12) p.y = height + 12;
        if (p.x < -12) p.x = width + 12;
        if (p.x > width + 12) p.x = -12;

        const twinkle = 0.45 + 0.55 * Math.sin(t * p.twinkleSpeed + p.twinklePhase);
        const a = p.alpha * twinkle * globalFade;
        if (a <= 0.01) continue;

        ctx.save();
        ctx.globalAlpha = a;
        ctx.shadowColor = '#fbbf24';
        ctx.shadowBlur = p.radius * 4.5;
        ctx.fillStyle = p.hue;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (t < 10.0) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    rafId = window.requestAnimationFrame(render);
    return () => {
      window.removeEventListener('resize', resize);
      window.cancelAnimationFrame(rafId);
    };
  }, [finished, reducedMotion]);

  if (finished || reducedMotion) {
    return null;
  }

  // Timeline curves:
  // 0.0 - 1.5s : Full dark screen with swirling golden stardust particles
  // 1.5 - 7.2s : Heavy velvet palace curtains slowly draw apart (0 -> 1)
  // 7.2 - 10.4s: Top valance & gathered side curtains fade softly out into full 3D theater set
  const darkOpacity = elapsedSec < 1.5 ? 1 : Math.max(0, 1 - (elapsedSec - 1.5) / 3.8);
  const rawPart = Math.min(1, Math.max(0, (elapsedSec - 1.5) / 5.7));
  const partEase =
    rawPart < 0.5
      ? 4 * rawPart * rawPart * rawPart
      : 1 - Math.pow(-2 * rawPart + 2, 3) / 2;
  const curtainShellFade = elapsedSec < 7.4 ? 1 : Math.max(0, 1 - (elapsedSec - 7.4) / 2.2);

  const activeLine = NARRATION_LINES.find((l) => elapsedSec >= l.start && elapsedSec < l.end) ?? null;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-40 overflow-hidden select-none"
      style={{ opacity: curtainShellFade }}
    >
      {/* Initial Pitch-Black Theater Darkness fading smoothly as golden light pours through curtains */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[#030208]"
        style={{ opacity: darkOpacity }}
      />

      {/* Left Palace Velvet Curtain Panel */}
      <div
        aria-hidden="true"
        className="absolute inset-y-0 left-0 w-[51vw] origin-left will-change-transform"
        style={{
          transform: `translate3d(${-partEase * 96}%, 0, 0) scaleX(${1 - partEase * 0.42})`,
          background:
            'repeating-linear-gradient(90deg, #1b0518 0px, #490d35 28px, #68144a 52px, #2b0722 80px, #120312 104px)',
          boxShadow: 'inset -26px 0 48px rgba(0, 0, 0, 0.72), 12px 0 36px rgba(0, 0, 0, 0.85)',
        }}
      >
        {/* Heavy Gold Bullion Fringe Border down inner curtain seam */}
        <div
          className="absolute inset-y-0 right-0 w-3 sm:w-4"
          style={{
            background:
              'linear-gradient(180deg, #fde047 0%, #d97706 45%, #fbbf24 75%, #b45309 100%)',
            boxShadow: '-3px 0 14px rgba(251, 191, 36, 0.55)',
          }}
        />
        {/* Decorative Gold Tie-Back Rope */}
        <div
          className="absolute right-0 top-[56%] h-2.5 w-24 sm:w-40 -translate-y-1/2 rounded-l-full"
          style={{
            background: 'linear-gradient(90deg, #92400e, #fbbf24, #fef08a)',
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.6)',
          }}
        />
      </div>

      {/* Right Palace Velvet Curtain Panel */}
      <div
        aria-hidden="true"
        className="absolute inset-y-0 right-0 w-[51vw] origin-right will-change-transform"
        style={{
          transform: `translate3d(${partEase * 96}%, 0, 0) scaleX(${1 - partEase * 0.42})`,
          background:
            'repeating-linear-gradient(90deg, #120312 0px, #2b0722 24px, #68144a 52px, #490d35 76px, #1b0518 104px)',
          boxShadow: 'inset 26px 0 48px rgba(0, 0, 0, 0.72), -12px 0 36px rgba(0, 0, 0, 0.85)',
        }}
      >
        {/* Heavy Gold Bullion Fringe Border down inner curtain seam */}
        <div
          className="absolute inset-y-0 left-0 w-3 sm:w-4"
          style={{
            background:
              'linear-gradient(180deg, #fde047 0%, #d97706 45%, #fbbf24 75%, #b45309 100%)',
            boxShadow: '3px 0 14px rgba(251, 191, 36, 0.55)',
          }}
        />
        {/* Decorative Gold Tie-Back Rope */}
        <div
          className="absolute left-0 top-[56%] h-2.5 w-24 sm:w-40 -translate-y-1/2 rounded-r-full"
          style={{
            background: 'linear-gradient(90deg, #fef08a, #fbbf24, #92400e)',
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.6)',
          }}
        />
      </div>

      {/* Top Royal Palace Golden Pelmet & Scalloped Valance Crown */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-10 sm:h-16"
        style={{
          background:
            'linear-gradient(180deg, #180416 0%, #420a30 72%, #b45309 92%, #fde047 100%)',
          boxShadow: '0 10px 30px rgba(0, 0, 0, 0.8)',
        }}
      >
        <div
          className="mx-auto mt-1 sm:mt-2 h-full max-w-md opacity-85"
          style={{
            background:
              'radial-gradient(ellipse at 50% 0%, rgba(251, 191, 36, 0.28) 0%, transparent 72%)',
          }}
        />
      </div>

      {/* Live Shimmering Golden Dust Particles Canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

      {/* Synchronized Deep Male Voiceover Subtitle & Audio Unlock Prompt */}
      <div className="absolute inset-x-0 bottom-[max(5.5rem,env(safe-area-inset-bottom))] flex flex-col items-center gap-2.5 px-4 text-center">
        <AnimatePresence mode="wait">
          {activeLine && (
            <motion.div
              key={activeLine.text}
              initial={{ opacity: 0, y: 10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.97 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="max-w-[90vw] sm:max-w-xl rounded-full border border-amber-300/35 bg-[#090514]/80 px-5 py-2 backdrop-blur-md shadow-[0_8px_32px_rgba(0,0,0,0.65)]"
            >
              <span
                className={
                  activeLine.text === 'SWAPNIL'
                    ? 'font-fredoka text-lg sm:text-2xl font-bold tracking-[0.28em] text-amber-300'
                    : 'font-poppins text-xs sm:text-base italic tracking-wide text-amber-100/95'
                }
              >
                {activeLine.text}
              </span>
            </motion.div>
          )}
        </AnimatePresence>

        {!voiceUnlocked && !isMuted && elapsedSec < 8.5 && (
          <button
            type="button"
            onClick={onUnlockVoice}
            className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-amber-300/60 bg-amber-400/15 px-4 py-1.5 text-[11px] sm:text-xs font-baloo font-semibold tracking-wider text-amber-200 backdrop-blur-md transition hover:bg-amber-400/25 active:scale-95"
          >
            <Volume2 className="h-3.5 w-3.5 text-amber-300 animate-pulse" />
            <span>TAP TO HEAR ROYAL NARRATOR</span>
          </button>
        )}
      </div>
    </div>
  );
};
