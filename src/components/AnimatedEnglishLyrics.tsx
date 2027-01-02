import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { getLyricAtTime } from '../data/birthdaySongLyrics';
import { soundEngine, type SoundState } from '../utils/soundEngine';

export interface AnimatedEnglishLyricsProps {
  soundState: SoundState;
  reducedMotion?: boolean;
  className?: string;
}

export const AnimatedEnglishLyrics: React.FC<AnimatedEnglishLyricsProps> = ({
  soundState,
  reducedMotion = false,
  className = '',
}) => {
  const isMusicActive = soundState.isPlaying && !soundState.isMuted && soundState.volume > 0;
  const [liveTime, setLiveTime] = useState(() => soundEngine.getLiveSongTime());

  useEffect(() => {
    if (!isMusicActive || reducedMotion) {
      setLiveTime(soundState.songTime);
      return;
    }

    let rafId = 0;
    const tick = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        setLiveTime(soundEngine.getLiveSongTime());
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isMusicActive, reducedMotion, soundState.songTime]);

  if (!isMusicActive) {
    return null;
  }

  const effectiveTime = reducedMotion ? soundState.songTime : liveTime;
  const activeCue = getLyricAtTime(effectiveTime);
  const duration = Math.max(0.4, activeCue.endSec - activeCue.startSec);
  const cueProgress = reducedMotion
    ? 1
    : Math.min(1, Math.max(0, (effectiveTime - activeCue.startSec) / duration));
  const words = activeCue.english.split(' ');

  return (
    <div className={`pointer-events-none max-w-[94vw] sm:max-w-xl ${className}`}>
      <AnimatePresence mode="wait">
        <motion.div
          key={activeCue.id}
          initial={{ opacity: 0, y: 6, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -5, scale: 0.98 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          className="inline-flex items-center gap-2.5 sm:gap-3 rounded-full border border-white/15 bg-[#120629]/86 px-4 sm:px-6 py-2 backdrop-blur-md shadow-[0_8px_24px_rgba(6,2,18,0.55),inset_0_1px_0_rgba(255,255,255,0.16)]"
        >
          <span className="flex items-end gap-[2.5px] h-3.5 shrink-0" aria-hidden="true">
            {[0, 1, 2].map((bar) => (
              <motion.span
                key={bar}
                animate={
                  reducedMotion
                    ? { height: '5px' }
                    : { height: ['5px', '13px', '7px', '12px', '5px'] }
                }
                transition={{
                  duration: 0.67 + bar * 0.12,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
                className="w-[3px] rounded-full bg-gradient-to-t from-pink-400 via-amber-300 to-white"
              />
            ))}
          </span>

          {/* Crisp Poppins Bold karaoke words with smooth beat-locked fill */}
          <span
            aria-label={activeCue.english}
            className="flex flex-wrap items-center justify-center gap-x-[0.34em] font-poppins text-xs sm:text-sm md:text-[15px] font-bold tracking-[0.015em] leading-snug"
          >
            {words.map((word, idx) => {
              const rawFill = (cueProgress * words.length - idx) * 1.12;
              const fillPct = reducedMotion ? 100 : Math.min(100, Math.max(0, Math.round(rawFill * 100)));
              const isSung = fillPct > 15;
              return (
                <span
                  key={`${activeCue.id}-w-${idx}`}
                  aria-hidden="true"
                  className="relative inline-block transition-transform duration-150"
                  style={{
                    transform: isSung && fillPct < 100 && !reducedMotion ? 'translateY(-1px)' : 'none',
                  }}
                >
                  {/* Unsung crisp muted base */}
                  <span className="text-purple-100/50">{word}</span>
                  {/* Glossy illuminated karaoke sweep */}
                  <span
                    className="absolute inset-y-0 left-0 overflow-hidden whitespace-nowrap font-bold bg-gradient-to-b from-white via-amber-200 to-pink-300 bg-clip-text text-transparent"
                    style={{
                      width: `${fillPct}%`,
                      filter: 'drop-shadow(0 1px 2px rgba(0, 0, 0, 0.45))',
                    }}
                  >
                    {word}
                  </span>
                </span>
              );
            })}
          </span>
        </motion.div>
      </AnimatePresence>
    </div>
  );
};
