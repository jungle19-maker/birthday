import React from 'react';
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';

export interface CinematicPostProcessingProps {
  enabled?: boolean;
  isLowPower?: boolean;
  bloomIntensity?: number;
}

/**
 * Film-like post-processing pipeline: soft warm Bloom for candle flames, golden
 * lantern & fairy sparkles, subtle cinema Vignette, and single-pass ACES Filmic
 * tone mapping (Canvas gl.toneMapping should be NoToneMapping when enabled).
 */
export const CinematicPostProcessing: React.FC<CinematicPostProcessingProps> = ({
  enabled = true,
  isLowPower = false,
  bloomIntensity = 0.42,
}) => {
  if (!enabled || isLowPower) {
    return null;
  }

  return (
    <EffectComposer enableNormalPass={false} multisampling={2}>
      <Bloom
        mipmapBlur
        intensity={bloomIntensity}
        luminanceThreshold={0.94}
        luminanceSmoothing={0.38}
      />
      <Vignette eskil={false} offset={0.22} darkness={0.42} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  );
};
