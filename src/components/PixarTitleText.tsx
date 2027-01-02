import React from 'react';

export interface PixarTitleTextProps {
  text: string;
  className?: string;
}

const PIXAR_LETTER_GRADIENTS = [
  'linear-gradient(180deg, #fff5f8 0%, #ff85b3 24%, #ff3d8b 62%, #d81b60 100%)', // Glossy Coral Pink
  'linear-gradient(180deg, #fffbeb 0%, #fde047 26%, #fb923c 66%, #ea580c 100%)', // Honey Amber Gold
  'linear-gradient(180deg, #fefce8 0%, #fef08a 26%, #facc15 64%, #ca8a04 100%)', // Sunbeam Yellow
  'linear-gradient(180deg, #ecfdf5 0%, #6ee7b7 24%, #2dd4bf 62%, #0d9488 100%)', // Mint Teal
  'linear-gradient(180deg, #f0f9ff 0%, #7dd3fc 24%, #38bdf8 62%, #0284c7 100%)', // Pixar Sky Blue
  'linear-gradient(180deg, #faf5ff 0%, #d8b4fe 24%, #c084fc 62%, #9333ea 100%)', // Royal Lilac
];

/**
 * Pixar-inspired extruded 3D rounded headline text using Fredoka weight with optical ExtraBold contour,
 * glossy vertical specular letter gradients, subtle 3D depth, and balanced multi-word wrapping.
 */
export const PixarTitleText: React.FC<PixarTitleTextProps> = ({ text, className = '' }) => {
  const words = text.split(' ');
  let colorCursor = 0;

  return (
    <span
      aria-label={text}
      className={`inline-flex flex-wrap items-center justify-center gap-x-[0.26em] gap-y-[0.06em] font-fredoka font-bold tracking-[0.02em] ${className}`}
    >
      <span className="sr-only">{text}</span>
      {words.map((word, wIdx) => {
        if (word === '❤️') {
          return (
            <span
              key={`heart-${wIdx}`}
              aria-hidden="true"
              className="relative inline-flex items-center justify-center px-[0.04em] select-none"
              style={{
                filter: 'drop-shadow(0 4px 6px rgba(10, 3, 24, 0.72)) drop-shadow(0 1px 0 rgba(255, 255, 255, 0.3))',
              }}
            >
              ❤️
            </span>
          );
        }

        const chars = Array.from(word);
        return (
          <span key={`${word}-${wIdx}`} aria-hidden="true" className="inline-flex whitespace-nowrap">
            {chars.map((ch, cIdx) => {
              const grad = PIXAR_LETTER_GRADIENTS[colorCursor % PIXAR_LETTER_GRADIENTS.length];
              colorCursor += 1;
              return (
                <span key={`${wIdx}-${cIdx}`} className="relative inline-block select-none">
                  {/* Back 3D extruded bevel + soft shadow */}
                  <span className="pixar-depth-layer font-fredoka font-bold" style={{ fontWeight: 800 }}>
                    {ch}
                  </span>
                  {/* Front glossy Pixar colorful gradient face */}
                  <span
                    className="pixar-gloss-face absolute inset-0 font-fredoka font-bold bg-clip-text text-transparent"
                    style={{
                      fontWeight: 800,
                      backgroundImage: grad,
                    }}
                  >
                    {ch}
                  </span>
                </span>
              );
            })}
          </span>
        );
      })}
    </span>
  );
};
