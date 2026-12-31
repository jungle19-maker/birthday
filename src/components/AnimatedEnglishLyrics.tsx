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
      <AnimatePresence mode="wait">
        <motion.div
          key={activeCue.id}
          initial={{ opacity: 0, y: 8, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -6, scale: 0.97 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          className="inline-flex items-center gap-2.5 rounded-full border border-pink-400/35 bg-gradient-to-r from-[#1a0936]/90 via-[#2a0c4a]/88 to-[#1a0936]/90 px-4 sm:px-5 py-1.5 backdrop-blur-md shadow-[0_8px_32px_rgba(236,72,153,0.34)]"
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
                className="w-[3px] rounded-full bg-gradient-to-t from-pink-500 via-amber-300 to-white"
              />
            ))}
          </span>

          <span
            className="font-poppins text-xs sm:text-sm md:text-base font-bold tracking-wide leading-snug bg-gradient-to-r from-pink-300 via-amber-200 to-white bg-clip-text text-transparent"
            style={{
              filter:
                'drop-shadow(0 0 10px rgba(255, 77, 148, 0.55)) drop-shadow(0 2px 10px rgba(251, 191, 36, 0.4))',
            }}
          >
            {activeCue.english}
          </span>
        </motion.div>
      </AnimatePresence>
    </div>
  );
};
