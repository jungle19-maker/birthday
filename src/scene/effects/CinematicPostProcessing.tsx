import React from 'react';
import {
  Bloom,
  EffectComposer,
  ToneMapping,
  Vignette,
} from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';

export interface CinematicPostProcessingProps {
  enabled?: boolean;
  isLowPower?: boolean;
  bloomIntensity?: number;
  enableDof?: boolean;
}

/**
 * Lightweight desktop cinematic post-processing pipeline:
 * - Lazy-loaded only on non-low-power desktop GPUs (mobile skips entirely)
 * - Sharp Mipmap Bloom + Vignette + ACES Filmic without heavy full-res DoF passes
 */
export const CinematicPostProcessing: React.FC<CinematicPostProcessingProps> = React.memo(
  ({ enabled = true, isLowPower = false, bloomIntensity = 0.34 }) => {
    if (!enabled || isLowPower) {
      return null;
    }

    return (
      <EffectComposer multisampling={0} enableNormalPass={false}>
        <Bloom
          mipmapBlur
          luminanceThreshold={0.90}
          luminanceSmoothing={0.28}
          intensity={bloomIntensity}
          radius={0.58}
        />
        <Vignette eskil={false} offset={0.32} darkness={0.30} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      </EffectComposer>
    );
  }
);

CinematicPostProcessing.displayName = 'CinematicPostProcessing';
