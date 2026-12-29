import React from 'react';

export interface CinematicPostProcessingProps {
  enabled?: boolean;
  isLowPower?: boolean;
  bloomIntensity?: number;
}

/**
 * Native WebGL ACES Filmic tone mapping + radial additive glow sprites are handled directly
 * in Canvas and scene props so desktop & mobile WebGL2 maintain true MSAA and never drop FBO frames.
 */
export const CinematicPostProcessing: React.FC<CinematicPostProcessingProps> = React.memo(() => {
  return null;
});

CinematicPostProcessing.displayName = 'CinematicPostProcessing';
