import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { getLyricAtTime } from '../data/birthdaySongLyrics';
import { type SoundState } from '../utils/soundEngine';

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
  if (!isMusicActive) {
    return null;
  }

  const activeCue = getLyricAtTime(soundState.songTime);

  return (
    <div className={`pointer-events-none max-w-[94vw] sm:max-w-xl ${className}`}>
      <AnimatePresence mode="popLayout">
        <motion.div
          key={activeCue.id}
          initial={{ opacity: 0, y: 10, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -8, scale: 0.96 }}
          transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
          className="inline-flex items-center gap-2.5 rounded-full border border-white/20 bg-slate-950/78 px-4 py-1.5 backdrop-blur-md shadow-[0_8px_28px_rgba(0,0,0,0.48)]"
        >
          <span className="flex items-end gap-[2.5px] h-3.5 shrink-0" aria-hidden="true">
            {[0, 1, 2].map((bar) => (
              <motion.span
                key={bar}
                animate={
                  reducedMotion
                    ? { height: '5px' }
                    : { height: ['5px', '14px', '7px', '13px', '5px'] }
                }
                transition={{
                  duration: 0.67 + bar * 0.12,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
                className="w-[3px] rounded-full"
                style={{ backgroundColor: activeCue.accentColor }}
              />
            ))}
          </span>

          <span
            className="font-poppins text-xs sm:text-sm md:text-base font-bold tracking-wide leading-snug"
            style={{
              color: activeCue.accentColor,
              textShadow: '0 2px 12px rgba(0,0,0,0.85)',
            }}
          >
            {activeCue.english}
          </span>
        </motion.div>
      </AnimatePresence>
    </div>
  );
};
