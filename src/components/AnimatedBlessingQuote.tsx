import React from 'react';
import { motion } from 'framer-motion';

export interface AnimatedBlessingQuoteProps {
  reducedMotion?: boolean;
  className?: string;
}

const SEGMENTS = [
  { text: 'May the universe always guide you toward ', tone: 'base' },
  { text: 'happiness', tone: 'gold' },
  { text: ', surround you with ', tone: 'base' },
  { text: 'genuine love', tone: 'pink' },
  { text: ', and bless you with reasons to smile ', tone: 'base' },
  { text: 'every single day.', tone: 'bright' },
] as const;

/**
 * Animated celestial birthday blessing quote with staggered phrase reveal
 * and lightweight GPU-composited breathing glow.
 */
export const AnimatedBlessingQuote: React.FC<AnimatedBlessingQuoteProps> = ({
  reducedMotion = false,
  className = '',
}) => {
  return (
    <motion.blockquote
      initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 10, scale: 0.98 }}
      animate={
        reducedMotion
          ? { opacity: 1 }
          : { opacity: 1, y: [0, -2, 0], scale: 1 }
      }
      transition={
        reducedMotion
          ? { duration: 0.2 }
          : {
              opacity: { duration: 0.55, delay: 0.1, ease: [0.22, 1, 0.36, 1] },
              scale: { duration: 0.55, delay: 0.1, ease: [0.22, 1, 0.36, 1] },
              y: { duration: 5.5, repeat: Infinity, ease: 'easeInOut', delay: 0.7 },
            }
      }
      className={`pointer-events-none relative mx-auto max-w-[92vw] sm:max-w-xl md:max-w-2xl overflow-hidden rounded-2xl border border-amber-200/30 bg-[#0d0522]/84 px-3.5 py-2 sm:px-6 sm:py-2.5 text-center backdrop-blur-md shadow-[0_12px_38px_rgba(10,4,28,0.65)] ${className}`}
    >
      {/* Subtle traveling starlight shimmer border highlight */}
      {!reducedMotion && (
        <motion.span
          aria-hidden="true"
          animate={{ x: ['-120%', '220%'] }}
          transition={{ duration: 6.5, repeat: Infinity, ease: 'easeInOut', repeatDelay: 2.5 }}
          className="pointer-events-none absolute inset-y-0 left-0 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-amber-200/12 to-transparent"
        />
      )}

      <p className="relative font-poppins text-[11px] sm:text-[13px] md:text-sm font-medium leading-snug sm:leading-relaxed text-purple-50/95 drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]">
        <span aria-hidden="true" className="mr-1.5 text-amber-300">
          ✦
        </span>
        {SEGMENTS.map((seg, i) => {
          const highlightClass =
            seg.tone === 'gold'
              ? 'font-semibold text-amber-200'
              : seg.tone === 'pink'
                ? 'font-semibold text-pink-200'
                : seg.tone === 'bright'
                  ? 'font-semibold text-white'
                  : '';
          return (
            <motion.span
              key={i}
              initial={reducedMotion ? { opacity: 1 } : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.35, delay: reducedMotion ? 0 : 0.12 + i * 0.06 }}
              className={highlightClass}
            >
              {seg.text}
            </motion.span>
          );
        })}{' '}
        <motion.span
          initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 3 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: reducedMotion ? 0 : 0.5 }}
          className="font-semibold text-amber-200"
        >
          You deserve all the beautiful things life has to offer.
        </motion.span>
        <span aria-hidden="true" className="ml-1.5 text-amber-300">
          ✦
        </span>
      </p>
    </motion.blockquote>
  );
};
