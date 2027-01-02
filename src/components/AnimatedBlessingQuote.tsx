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
 * Refined Nunito Sans birthday blessing card with calm staggered phrase reveal,
 * soft depth, clean readability, and zero visual clutter.
 */
export const AnimatedBlessingQuote: React.FC<AnimatedBlessingQuoteProps> = ({
  reducedMotion = false,
  className = '',
}) => {
  return (
    <motion.blockquote
      initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 10, scale: 0.985 }}
      animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.55, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
      className={`pointer-events-none relative mx-auto max-w-[92vw] sm:max-w-xl md:max-w-2xl rounded-2xl border border-white/15 bg-[#100626]/82 px-4 py-2.5 sm:px-6 sm:py-3 text-center backdrop-blur-md shadow-[0_10px_28px_rgba(8,3,22,0.55),inset_0_1px_0_rgba(255,255,255,0.14)] ${className}`}
    >
      <p
        className="font-nunito text-[12px] sm:text-[13.5px] md:text-[15px] font-semibold leading-[1.58] sm:leading-[1.65] tracking-[0.012em] text-purple-100/95"
        style={{ textShadow: '0 1px 4px rgba(0, 0, 0, 0.55)' }}
      >
        <span aria-hidden="true" className="mr-1.5 text-amber-300/90">
          ✦
        </span>
        {SEGMENTS.map((seg, i) => {
          const highlightClass =
            seg.tone === 'gold'
              ? 'font-bold text-amber-200'
              : seg.tone === 'pink'
                ? 'font-bold text-pink-200'
                : seg.tone === 'bright'
                  ? 'font-bold text-white'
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
          className="font-bold text-amber-200"
        >
          You deserve all the beautiful things life has to offer.
        </motion.span>
        <span aria-hidden="true" className="ml-1.5 text-amber-300/90">
          ✦
        </span>
      </p>
    </motion.blockquote>
  );
};
